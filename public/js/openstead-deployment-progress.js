import { logConsole } from "./openstead-log-console.js?v=observability-1";

const terminal = new Set(["live", "failed", "cancelled", "superseded"]);
const labels = {
    queued: "Queued",
    preparing: "Preparing",
    cloning: "Fetching source",
    building: "Building",
    predeploy: "Running pre-deploy checks",
    deploying: "Deploying",
    checking: "Checking readiness",
    live: "Live",
    failed: "Failed",
    cancelled: "Cancelled",
    superseded: "Superseded",
};
const failureLabels = { application: "Application failure", platform: "Platform failure", unknown: "Deployment failure" };

export function watchDeployment(panel, { workspaceId, serviceId, deploymentId, request, onStatus }) {
    const path = `/api/v1/workspaces/${workspaceId}/services/${serviceId}`;
    const state = panel.querySelector("[data-deployment-state]");
    const detail = panel.querySelector("[data-deployment-detail]");
    const logs = logConsole("Deployment output", { follow: true, find: true, refresh: () => void refresh() });
    panel.querySelector("[data-deployment-logs]").append(logs.element);
    const steps = panel.querySelector("[data-deployment-steps]");
    const metadata = panel.querySelector("[data-deployment-metadata]");
    const refreshError = panel.querySelector("[data-deployment-refresh-error]");
    const retry = panel.querySelector("[data-deployment-retry]");
    const open = panel.querySelector("[data-deployment-open]");
    let cursor;
    let entries = [];
    let failures = 0;
    let running = false;
    let timer;

    async function refresh() {
        if (running || !panel.isConnected) return;
        clearTimeout(timer);
        running = true;
        retry.hidden = true;
        let delay;
        try {
            const { deployment } = await request(path + "/deploys/" + deploymentId);
            state.textContent = labels[deployment.status] ?? deployment.status;
            state.dataset.state = deployment.status;
            const duration = deployment.startedAt && deployment.finishedAt
                ? Math.max(0, Math.round((new Date(deployment.finishedAt) - new Date(deployment.startedAt)) / 1000))
                : null;
            const fields = [
                ["Created", new Date(deployment.createdAt).toLocaleString()],
                ["Trigger", deployment.trigger.replaceAll("_", " ")],
                ...(deployment.commitSha ? [["Commit", deployment.commitSha.slice(0, 8)]] : []),
                ...(deployment.commitSha && deployment.branch ? [["Branch", deployment.branch]] : []),
                ...(duration != null ? [["Duration", duration < 60 ? `${duration}s` : `${Math.floor(duration / 60)}m ${duration % 60}s`]] : []),
            ];
            metadata.replaceChildren(...fields.map(([name, value]) => {
                const field = document.createElement("div");
                const title = document.createElement("dt");
                const text = document.createElement("dd");
                title.textContent = name;
                text.textContent = value;
                field.append(title, text);
                return field;
            }));
            const stages = [...new Set((deployment.steps ?? []).map(step => step.name))];
            steps.replaceChildren(...stages.map(name => {
                const item = document.createElement("li");
                item.className = "openstead-release-stage";
                if (name === deployment.status) {
                    item.classList.add("font-semibold");
                    item.setAttribute("aria-current", "step");
                }
                item.textContent = labels[name] ?? name;
                return item;
            }));
            steps.hidden = !stages.length;
            onStatus?.(deployment.status);
            const reason = deployment.failure?.message || deployment.error;
            detail.textContent = deployment.status === "failed" && reason
                ? [failureLabels[deployment.failure?.source], reason].filter(Boolean).join(" · ")
                : deployment.blockedReason ?? "";

            if (deployment.status === "live" && open.hidden) {
                const { service } = await request(path);
                if (service.liveDeploymentId === deploymentId && /^https?:\/\//i.test(service.url ?? "")) {
                    open.href = service.url;
                    open.hidden = false;
                }
            }

            const query = new URLSearchParams({ deployment: deploymentId, limit: "100", hours: "720" });
            if (cursor != null) query.set("after", cursor);
            const batch = await request(path + "/logs?" + query);
            if (batch.items.length || !entries.length) {
                entries = [...entries, ...batch.items].slice(-500);
                logs.update(entries, { empty: terminal.has(deployment.status)
                    ? "No deployment logs were recorded." : "Waiting for deployment output…" });
            }
            cursor = batch.cursor;
            refreshError.textContent = "";
            failures = 0;
            if (batch.hasMore) delay = 250;
            else if (!terminal.has(deployment.status)) delay = 3000;
        } catch (error) {
            refreshError.textContent = error.status === 401 ? "Reload this page to sign in again."
                : error.status === 403 || error.status === 404 ? "This deployment is unavailable to your account."
                    : "Deployment status or logs could not be refreshed.";
            if (![401, 403, 404].includes(error.status)) {
                failures++;
                if (failures < 4) delay = 3000 * 2 ** failures;
                else retry.hidden = false;
            }
        } finally {
            running = false;
            if (delay && panel.isConnected) timer = setTimeout(refresh, delay);
        }
    }

    retry.addEventListener("click", () => {
        failures = 0;
        void refresh();
    });
    panel.hidden = false;
    panel.querySelector('[tabindex="-1"]')?.focus();
    void refresh();
}
