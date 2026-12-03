import { post, request } from "./openstead-api.js";
import { button, createElement, link, urlFor } from "./openstead-ui.js";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const title = text => createElement("h3", text, "text-sm font-semibold");
const note = text => createElement("p", text, "text-sm text-neutral-500 dark:text-fg-dim");

export function diagnosisEvidence(diagnosis) {
    const category = {
        application: "Application",
        configuration: "Configuration",
        platform: "Openstead infrastructure",
        unknown: "Cause uncertain",
    }[diagnosis.category];
    const items = [note(category), title(diagnosis.summary)];
    if (diagnosis.evidence) {
        const { source, logId, message } = diagnosis.evidence;
        const excerpt = createElement("pre", message,
            "max-h-48 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/10");
        excerpt.tabIndex = 0;
        items.push(note(logId ? `${source} log · Line ${logId}` : source), excerpt);
    }
    items.push(title(diagnosis.setting ?? "Next step"), createElement("p", diagnosis.nextStep, "text-sm"));
    return items;
}

export function repairReview({ workspace, service, deployment }) {
    const path = `/api/v1/workspaces/${workspace}/services/${service}`;
    const read = suffix => request(path + suffix);
    const href = (tab, params) => urlFor("/onboarding", { step: "openstead-service", workspace, service, tab, ...params });
    const releaseId = deployment;
    const suffix = `/deploys/${releaseId}/repair`;
    const review = createElement("div", null, "space-y-3 border-t border-neutral-200 pt-3 dark:border-white/10");
    const status = note("");
    status.setAttribute("role", "status");
    const content = createElement("div", null, "space-y-3");
    let timer;

    function diff(change) {
        const block = createElement("pre", null, "overflow-auto whitespace-pre-wrap rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/10");
        block.setAttribute("aria-label", `${change.label} diff`);
        block.tabIndex = 0;
        block.append(createElement("span", `− ${change.before}\n`, "text-red-700 dark:text-red-300"),
            createElement("span", `+ ${change.after}`, "text-green-700 dark:text-green-300"));
        return block;
    }

    function showPreview(preview) {
        clearTimeout(timer);
        const { serviceId: previewService, deploymentId, commitSha, status: state } = preview;
        const descriptions = {
            live: "Passed the build and runtime readiness checks.",
            failed: "The preview failed. Review its deployment logs.",
            expired: "This repair preview has expired.",
            cancelled: "The repair preview was cancelled.",
            superseded: "This repair preview is no longer current.",
            unavailable: "The preview run is unavailable.",
        };
        content.replaceChildren(title("Isolated repair preview"));
        if (preview.diff) content.append(diff(preview.diff));
        if (commitSha) content.append(note(`Commit ${commitSha.slice(0, 12)} · Expires ${date.format(new Date(preview.expiresAt))}`));
        if (deploymentId && previewService) content.append(link("View preview deployment logs",
            href("deployments", { service: previewService, deployment: deploymentId })));
        status.textContent = descriptions[state] ?? `Preview status: ${state}`;
        if (!Object.hasOwn(descriptions, state)) {
            timer = setTimeout(async () => {
                if (!review.isConnected) return;
                try {
                    const { preview: current } = await read(suffix);
                    if (current) showPreview(current);
                } catch {
                    status.textContent = "Could not refresh the preview. Open its deployment logs for the current status.";
                }
            }, 5000);
        }
    }

    const inspect = button("Review suggested fix", async () => {
        inspect.disabled = true;
        status.textContent = "Checking the deployed commit…";
        try {
            const { proposal, preview } = await read(suffix + "?proposal=1");
            if (preview) {
                showPreview(preview);
            } else if (proposal) {
                content.replaceChildren(title(proposal.label), diff(proposal), note(`Commit ${proposal.commitSha.slice(0, 12)}`),
                    note(`Runs a private preview for ${proposal.expiresInHours} hours using your workspace allowances. Production variables, databases, volumes and pre-deploy commands are excluded.`));
                const approve = button("Approve and run preview", async () => {
                    approve.disabled = inspect.disabled = true;
                    status.textContent = "Queueing the approved preview…";
                    try {
                        const { preview } = await post(path + suffix, { approval: proposal.approval });
                        showPreview(preview);
                    } catch (error) {
                        status.textContent = error.message;
                    } finally {
                        approve.disabled = inspect.disabled = false;
                    }
                }, { primary: true });
                approve.disabled = !proposal.canRunPreview;
                content.append(approve);
                status.textContent = proposal.canRunPreview
                    ? "Review the change before approving."
                    : "The V3 preview worker is offline. You can review the diff now and retry when it is available.";
            } else {
                content.replaceChildren();
                status.textContent = "No supported fix could be verified for this release.";
            }
        } catch (error) {
            status.textContent = error.message;
        } finally {
            inspect.disabled = false;
        }
    });
    review.append(inspect, content, status);
    return review;
}
