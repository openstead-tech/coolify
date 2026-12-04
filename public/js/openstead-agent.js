import { mountAgentSetup } from "./openstead-agent-setup.js?v=1";
import { recordId, request } from "./openstead-api.js";
import { createElement, link, urlFor } from "./openstead-ui.js";
import { diagnosisEvidence, repairReview } from "./openstead-repair.js";

const installed = new WeakSet();
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const modelNotice = "OpenRouter receives your question and diagnostic labels. Keep secrets out of your message.";

function mount() {
    const root = document.querySelector("[data-openstead-agent]");
    if (!root || installed.has(root)) return;
    installed.add(root);

    const composer = root.querySelector("[data-agent-composer]");
    const input = composer.elements.question;
    const send = composer.querySelector("[type=submit]");
    const picker = root.querySelector("[data-agent-picker]");
    const context = root.querySelector("[data-agent-context]");
    const contextName = root.querySelector("[data-agent-context-name]");
    const provider = root.querySelector("[data-agent-provider]");
    const status = root.querySelector("[data-agent-status]");
    const thread = root.querySelector("[data-agent-result]");
    const [workspace, service, deployment] = picker.querySelectorAll("select");
    let current = null;
    let latestFailure = "";
    let sequence = 0;
    let asking = false;

    function updateComposer() {
        send.disabled = asking || !current?.modelAvailable || !input.value.trim();
        provider.dataset.available = current?.modelAvailable ? "true" : "false";
    }

    function options(select, placeholder, entries, selected) {
        select.replaceChildren(new Option(placeholder, ""), ...entries.map(([value, label]) => new Option(label, value)));
        select.value = entries.some(([value]) => value === selected) ? selected : "";
        select.disabled = entries.length === 0;
    }

    function routeContext() {
        const params = new URLSearchParams(location.search);
        return ["workspace", "service", "deployment"].map(key => {
            const value = params.get(key);
            return recordId.test(value) ? value : "";
        });
    }

    function selectContext(workspaceId, serviceId, deploymentId) {
        const entries = Object.entries({ workspace: workspaceId, service: serviceId, deployment: deploymentId })
            .filter(([, value]) => value);
        history.pushState(history.state, "", urlFor("/agent", entries).replace(/\?$/, ""));
        return load();
    }

    function message(text, author = "agent", body = thread) {
        const node = createElement("article", text,
            "openstead-agent-message" + (author === "user" ? " openstead-agent-message--user" : ""));
        node.setAttribute("aria-label", author === "user" ? "You" : "Openstead Agent");
        body.append(node);
        return node;
    }

    function diagnosisMessage({ diagnosis, logUrl, permissions, ids }) {
        message("Why did this deployment fail?", "user");
        const card = message(null);
        card.classList.add("space-y-3");
        card.append(...diagnosisEvidence(diagnosis), link("Deployment logs", logUrl));
        if (permissions.repair) card.append(repairReview(ids));
        return card;
    }

    async function load() {
        const version = ++sequence;
        const [workspaceId, serviceId, deploymentId] = routeContext();
        thread.replaceChildren();
        current = null;
        latestFailure = "";
        asking = false;
        updateComposer();
        status.textContent = "Loading deployment context…";
        try {
            const overview = await request(urlFor("/api/v1/console", { mode: "overview", strict: "1", ...(workspaceId && { workspace: workspaceId }) }));
            if (version !== sequence || !root.isConnected) return;
            options(workspace, "Choose a workspace", overview.workspaces.map(item => [item.id, item.name]), overview.selected);
            const services = overview.services.filter(item => !item.archived);
            const picked = services.find(item => item.id === serviceId);
            options(service, "Choose a service", services.map(item => [item.id, item.name]), picked?.id);
            options(deployment, "Choose a failed deployment", []);
            contextName.textContent = picked?.name ?? "Apps";
            if (overview.accessError || !picked) {
                status.textContent = overview.accessError || (services.length ? "Choose an app to start." : "This workspace has no services yet.");
                return;
            }

            const path = `/api/v1/workspaces/${overview.selected}/services/${picked.id}`;
            const [releases, selected] = await Promise.all([
                request(path + "/deploys"),
                deploymentId ? request(path + "/deploys/" + deploymentId) : null,
            ]);
            if (version !== sequence || !root.isConnected) return;
            const failures = releases.items.filter(item => item.status === "failed")
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            latestFailure = failures[0]?.id ?? "";
            const rows = new Map(failures.map(item => [item.id, item]));
            if (selected?.deployment?.status === "failed") rows.set(selected.deployment.id, selected.deployment);
            options(deployment, "Choose a failed deployment", [...rows.values()].map(item => [
                item.id, [item.commitSha?.slice(0, 8), date.format(new Date(item.createdAt))].filter(Boolean).join(" · "),
            ]), deploymentId);
            if (!deployment.value) {
                status.textContent = rows.size ? "Choose a failed deployment or use a suggested action." : "No failed deployments found for this service.";
                return;
            }
            const suffix = path + "/deploys/" + deploymentId;
            const [details, { diagnosis, modelAvailable }] = await Promise.all([request(path), request(suffix + "/diagnosis")]);
            if (version !== sequence || !root.isConnected) return;
            const ids = { workspace: overview.selected, service: picked.id, deployment: deploymentId };
            const logUrl = urlFor("/onboarding", { step: "openstead-service", ...ids, tab: "deployments" });
            current = { ids, logUrl, diagnosis, endpoint: suffix + "/explanation",
                permissions: { repair: details.permissions?.write && details.service.kind === "web" },
                modelAvailable: details.permissions?.write && modelAvailable };
            current.card = diagnosisMessage(current);
            status.textContent = current.modelAvailable ? modelNotice : "You can review the diagnosis and supported fixes here.";
            updateComposer();
        } catch (error) {
            if (version !== sequence) return;
            status.textContent = error.message;
            if (error.status === 401) thread.append(link("Sign in", urlFor("/login", { next: location.pathname + location.search })));
        }
    }

    async function runSuggested(action) {
        if (action === "context") {
            context.open = true;
            context.querySelector("summary").focus();
            return;
        }
        if (!current && latestFailure) {
            const pending = selectContext(workspace.value, service.value, latestFailure);
            const version = sequence;
            await pending;
            if (sequence !== version) return;
        }
        if (!current) {
            context.open = true;
            (service.value ? deployment : service).focus();
            return;
        }
        context.open = false;
        if (action === "logs") {
            location.assign(current.logUrl);
            return;
        }
        const review = current.card.querySelector("button");
        if (action === "repair" && review) {
            review.click();
            review.focus();
        } else {
            current.card.scrollIntoView({ block: "nearest" });
            if (action === "repair") status.textContent = "Fix review is available to developers on supported web deployments.";
        }
    }

    composer.addEventListener("submit", async event => {
        event.preventDefault();
        const question = input.value.trim();
        if (!question || !current?.modelAvailable || asking) return;
        const version = sequence;
        asking = true;
        input.value = "";
        updateComposer();
        message(question, "user");
        const answer = message("Thinking…");
        try {
            const { csrfToken } = await request("/api/bootstrap");
            if (version !== sequence) return;
            const { explanation } = await request(current.endpoint, {
                method: "POST", timeout: 50000,
                headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
                body: JSON.stringify({ consent: true, question }),
            });
            answer.textContent = explanation;
        } catch (error) {
            answer.textContent = error.message;
        } finally {
            if (version === sequence) {
                asking = false;
                updateComposer();
            }
        }
    });
    input.addEventListener("input", updateComposer);
    input.addEventListener("keydown", event => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        if (!send.disabled) composer.requestSubmit();
    });
    mountAgentSetup(root, workspace, load);

    root.querySelectorAll("[data-agent-action]").forEach(button => {
        button.addEventListener("click", () => void runSuggested(button.dataset.agentAction));
    });
    root.addEventListener("click", event => {
        if (!context.contains(event.target) && !event.target.closest("[data-agent-action]")) context.open = false;
    });
    context.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !context.open) return;
        context.open = false;
        context.querySelector("summary").focus();
    });
    workspace.addEventListener("change", () => void selectContext(workspace.value));
    service.addEventListener("change", () => void selectContext(workspace.value, service.value));
    deployment.addEventListener("change", () => {
        if (deployment.value) context.open = false;
        void selectContext(workspace.value, service.value, deployment.value);
    });
    const navigate = () => { if (root.isConnected) void load(); };
    window.addEventListener("popstate", navigate);
    document.addEventListener("livewire:navigating", () => window.removeEventListener("popstate", navigate), { once: true });
    void load();
}

document.addEventListener("livewire:navigated", mount);
mount();
