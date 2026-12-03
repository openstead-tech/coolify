import { post, recordId, request } from "./openstead-api.js";
import { button, createElement, link, urlFor } from "./openstead-ui.js";
import { diagnosisEvidence, repairReview } from "./openstead-repair.js";

const installed = new WeakSet();
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const note = text => createElement("p", text, "text-sm text-neutral-500 dark:text-fg-dim");

function mount() {
    const root = document.querySelector("[data-openstead-agent]");
    if (!root || installed.has(root)) return;
    installed.add(root);
    const picker = root.querySelector("[data-agent-picker]");
    const status = root.querySelector("[data-agent-status]");
    const result = root.querySelector("[data-agent-result]");
    const { workspace, service, deployment } = picker.elements;
    let sequence = 0;

    function options(select, placeholder, entries, selected) {
        select.replaceChildren(new Option(placeholder, ""), ...entries.map(([value, label]) => new Option(label, value)));
        select.value = entries.some(([value]) => value === selected) ? selected : "";
        select.disabled = entries.length === 0;
    }

    function routeContext() {
        const params = new URLSearchParams(location.search);
        return Array.from(["workspace", "service", "deployment"], key => {
            const value = params.get(key);
            return recordId.test(value) ? value : "";
        });
    }

    function selectContext(workspaceId, serviceId, deploymentId) {
        const entries = Object.entries({ workspace: workspaceId, service: serviceId, deployment: deploymentId })
            .filter(([, value]) => value);
        history.pushState(history.state, "", urlFor("/agent", entries).replace(/\?$/, ""));
        void load();
    }

    async function load() {
        const version = ++sequence;
        const [workspaceId, serviceId, deploymentId] = routeContext();
        result.replaceChildren();
        status.textContent = "Loading deployment context…";
        picker.hidden = true;
        try {
            const overview = await request(urlFor("/api/v1/console", { mode: "overview", strict: "1", ...(workspaceId && { workspace: workspaceId }) }));
            if (version !== sequence || !root.isConnected) return;
            options(workspace, "Choose a workspace", overview.workspaces.map(item => [item.id, item.name]), overview.selected);
            const services = overview.services.filter(item => !item.archived);
            const picked = services.find(item => item.id === serviceId);
            options(service, "Choose a service", services.map(item => [item.id, item.name]), picked?.id);
            options(deployment, "Choose a failed deployment", []);
            picker.hidden = false;
            if (overview.accessError || !picked) {
                status.textContent = overview.accessError || (services.length ? "Choose a service to find a failed deployment." : "This workspace has no services yet.");
                return;
            }

            const path = `/api/v1/workspaces/${overview.selected}/services/${picked.id}`;
            const [details, releases, selected] = await Promise.all([
                request(path),
                request(path + "/deploys"),
                deploymentId ? request(path + "/deploys/" + deploymentId) : null,
            ]);
            if (version !== sequence || !root.isConnected) return;
            const failures = new Map(releases.items.filter(item => item.status === "failed").map(item => [item.id, item]));
            if (selected?.deployment.status === "failed") failures.set(selected.deployment.id, selected.deployment);
            options(deployment, "Choose a failed deployment", [...failures.values()].map(item => [
                item.id, [item.commitSha?.slice(0, 8), date.format(new Date(item.createdAt))].filter(Boolean).join(" · "),
            ]), deploymentId);
            if (!deployment.value) {
                status.textContent = failures.size ? "Choose a failed deployment to investigate." : "No failed deployments found for this service.";
                return;
            }
            status.textContent = "";
            const card = createElement("article", null, "application-settings-section min-w-0");
            const header = createElement("header", null, "application-settings-section-header");
            header.append(createElement("h2", "Deployment diagnosis", "font-semibold"), link("Deployment logs",
                urlFor("/onboarding", { step: "openstead-service", workspace: overview.selected, service: picked.id, tab: "deployments", deployment: deploymentId })));
            const body = createElement("div", null, "application-settings-section-body space-y-4");
            const evidence = createElement("div", null, "space-y-3");
            evidence.setAttribute("aria-live", "polite");
            body.append(evidence);
            card.append(header, body);
            const prompt = createElement("p", "Why did this deployment fail?",
                "ml-auto w-fit max-w-full rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm dark:border-white/10 dark:bg-panel");
            result.append(prompt, card);
            evidence.append(note("Checking the release evidence…"));
            const { diagnosis, modelAvailable } = await request(path + "/deploys/" + deploymentId + "/diagnosis");
            if (version !== sequence || !card.isConnected) return;
            evidence.replaceChildren(...diagnosisEvidence(diagnosis));
            if (details.permissions?.write && details.service.kind === "web") {
                body.append(repairReview({ workspace: overview.selected, service: picked.id, deployment: deploymentId }));
            }
            if (details.permissions?.write && modelAvailable) addExplanation(body, path + "/deploys/" + deploymentId + "/explanation");
        } catch (error) {
            if (version !== sequence) return;
            result.replaceChildren();
            status.textContent = error.message;
            if (error.status === 401) result.append(link("Sign in", urlFor("/login", { next: location.pathname + location.search })));
        }
    }

    picker.addEventListener("submit", event => event.preventDefault());
    workspace.addEventListener("change", () => selectContext(workspace.value));
    service.addEventListener("change", () => selectContext(workspace.value, service.value));
    deployment.addEventListener("change", () => selectContext(workspace.value, service.value, deployment.value));
    const navigate = () => { if (root.isConnected) void load(); };
    window.addEventListener("popstate", navigate);
    document.addEventListener("livewire:navigating", () => window.removeEventListener("popstate", navigate), { once: true });
    void load();
}

function addExplanation(body, endpoint) {
    const disclosure = createElement("details", null, "space-y-3");
    disclosure.append(createElement("summary", "AI explanation", "cursor-pointer font-semibold"));
    const response = note("");
    response.setAttribute("role", "status");
    const ask = button("Explain with OpenRouter", async () => {
        ask.disabled = true;
        response.textContent = "Requesting an explanation…";
        try {
            const { explanation } = await post(endpoint, { consent: true });
            response.textContent = explanation;
        } catch (error) {
            response.textContent = error.message;
        } finally {
            ask.disabled = false;
        }
    });
    disclosure.append(note("This sends the failure category and setting name to OpenRouter."), ask, response);
    body.append(disclosure);
}

document.addEventListener("livewire:navigated", mount);
mount();
