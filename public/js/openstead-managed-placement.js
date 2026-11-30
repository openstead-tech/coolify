import { watchDeployment } from "./openstead-deployment-progress.js";
import { githubPicker } from "./openstead-github-picker.js";

// Keep the managed flow on the Openstead browser session, distinct from
// Coolify's self-hosted team and server credentials.
const api = "/openstead-api";
const recordId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const databases = new Set(["postgres", "mysql", "redis"]);

class RequestError extends Error {
    constructor(status, body) {
        super(body?.errors?.map(({ message }) => message).filter(Boolean).join(" ") || "Openstead could not complete the request.");
        this.status = status;
    }
}

async function request(path, options) {
    const response = await fetch(api + path, { ...options, credentials: "same-origin", cache: "no-store", signal: options?.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) throw new RequestError(response.status, body);
    return body;
}

async function post(path, payload, requestId) {
    const { csrfToken } = await request("/api/bootstrap");
    return request(path, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
            ...(requestId && { "Idempotency-Key": requestId }),
        },
        body: JSON.stringify(payload),
    });
}

function options(select, entries, selected) {
    select.replaceChildren(...entries.map(({ id, name }) => new Option(name, id)));
    if (entries.some(({ id }) => id === selected)) select.value = selected;
}

function install(root) {
    const kind = root.dataset.resourceKind;
    const hasSource = !databases.has(kind);
    const signIn = root.querySelector("[data-openstead-managed-login]");
    const create = root.querySelector("[data-openstead-managed-create]");
    const status = root.querySelector("[data-openstead-managed-status]");
    const error = root.querySelector("[data-openstead-managed-error]");
    const retry = root.querySelector("[data-openstead-managed-retry]");
    const finished = root.querySelector("[data-openstead-managed-finished]");
    const deployDraft = root.querySelector("[data-openstead-deploy-draft]");
    const progress = root.querySelector("[data-openstead-deployment-progress]");
    const sourceStep = root.querySelector("[data-openstead-source]");
    const configurationStep = root.querySelector("[data-openstead-configuration]");
    const heading = root.querySelector("[data-openstead-heading]");
    const continueButton = root.querySelector("[data-openstead-continue]");
    const field = name => create.elements.namedItem(name);
    const draft = create.querySelector('[value="save"]');
    const deploy = create.querySelector('[value="deploy"]');
    const firstHeading = heading.textContent;
    let configuring = !hasSource;
    let overview;
    let loading = false;
    let requestedWorkspace;
    let lastSuggestedName = "";
    let priceCheck = 0;
    const requestKeys = new Map();
    const githubRoot = root.querySelector("[data-github-picker]");
    const github = githubRoot && githubPicker(githubRoot, { request, post, kind, onChange: preferences, onSelect: showConfiguration });
    const returning = new URLSearchParams(location.search);
    let tracking = {
        workspaceId: returning.get("workspace"),
        serviceId: returning.get("service"),
        deploymentId: returning.get("deployment"),
    };
    if (!recordId.test(tracking.workspaceId) || !recordId.test(tracking.serviceId) ||
        (tracking.deploymentId && !recordId.test(tracking.deploymentId))) tracking = null;

    const returnWorkspace = tracking?.workspaceId ?? (recordId.test(returning.get("workspace")) ? returning.get("workspace") : "");
    const servicePath = ({ workspaceId, serviceId }) => `/api/v1/workspaces/${workspaceId}/services/${serviceId}`;

    function showService(service, workspaceId) {
        tracking = { workspaceId, serviceId: service.id, deploymentId: service.deploymentId };
        const url = new URL(location.href);
        url.searchParams.delete("github");
        url.searchParams.set("workspace", workspaceId);
        url.searchParams.set("service", service.id);
        if (service.deploymentId) url.searchParams.set("deployment", service.deploymentId);
        history.replaceState(history.state, "", url);
        create.hidden = true;
        heading.textContent = service.deploymentId ? "Deployment" : "Saved draft";
        finished.hidden = false;
        deployDraft.hidden = !!service.deploymentId || deploy.hidden || service.status !== "draft";
        status.textContent = service.deploymentId ? service.name : `Saved ${service.name} as a draft in Openstead.`;
        if (service.deploymentId) watchDeployment(progress, { ...tracking, request });
    }

    function preferences() {
        const project = overview?.projects.find(({ id }) => id === field("project").value);
        const environments = project?.environments ?? [];
        const newProject = field("project").value === "new";
        root.querySelector("[data-new-project]").hidden = !newProject;
        field("projectName").disabled = !newProject;
        root.querySelector("[data-environment]").hidden = newProject;
        field("environment").required = !newProject;
        field("environment").disabled = newProject;
        options(field("environment"), environments, field("environment").value);
        const source = field("sourceType")?.value;
        if (hasSource) {
            githubRoot.hidden = source !== "github";
            root.querySelectorAll("[data-git-setting]").forEach(label => {
                label.hidden = label.querySelector("input").disabled = source === "image";
            });
            if (kind === "cron") field("startCommand").required = source !== "image";
            root.querySelectorAll("[data-repository]").forEach(node => { node.hidden = source !== "repository"; });
            root.querySelector("[data-image]").hidden = source !== "image";
            field("repository").required = source === "repository";
            field("repository").disabled = field("branch").disabled = source !== "repository";
            field("image").required = source === "image";
            field("image").disabled = source !== "image";
        }
        if (source === "github" && github.selection) {
            const repository = github.selection.fullName.split("/").at(-1);
            const suggested = repository.toLowerCase().replace(/[^a-z0-9-]+/g, "-")
                .replace(/^-+|-+$/g, "").slice(0, 63);
            if (suggested !== lastSuggestedName && (!field("name").value || field("name").value === lastSuggestedName)) {
                field("name").value = suggested;
            }
            lastSuggestedName = suggested;
        }
        field("projectName").placeholder = field("name").value || "Defaults to the service name";
        if (hasSource) {
            continueButton.hidden = source === "github";
            root.querySelector("[data-openstead-branch]").hidden = source !== "github";
        }
        draft.disabled = deploy.disabled = loading || (!newProject && !environments.length)
            || (source === "github" && !github.source);
    }

    function showSource() {
        configuring = !hasSource;
        sourceStep.hidden = !hasSource;
        configurationStep.hidden = hasSource;
        heading.textContent = firstHeading;
    }

    function showConfiguration() {
        if (loading || !overview || configuring) return;
        const method = field("sourceType").value;
        for (const input of sourceStep.querySelectorAll("input")) {
            if (!input.disabled && !input.reportValidity()) return;
        }
        if (method === "github" && !github.selection) return;
        const sourceLabel = root.querySelector("[data-openstead-source-label]");
        sourceLabel.textContent = method === "github" ? github.selection.fullName
            : method === "image" ? field("image").value : field("repository").value;
        root.querySelector("[data-openstead-selected-source]").hidden = false;
        configuring = true;
        sourceStep.hidden = true;
        configurationStep.hidden = false;
        heading.textContent = kind === "web" ? "Configure project" : firstHeading;
        heading.focus();
        preferences();
    }

    async function overviewFor(workspace = "") {
        requestedWorkspace = workspace;
        showSource();
        signIn.hidden = true;
        create.hidden = true;
        retry.hidden = true;
        status.textContent = "Loading deployment settings…";
        try {
            if (tracking) {
                const { service } = await request(servicePath(tracking));
                if (tracking.deploymentId) service.deploymentId = tracking.deploymentId;
                else if (!service.deploymentId) {
                    const { capabilities } = await request("/api/v1/catalog");
                    deploy.hidden = !(capabilities.deployments && capabilities.workerOnline);
                }
                showService(service, tracking.workspaceId);
                if (!service.deploymentId && deploy.hidden) {
                    status.textContent += " Deployments are currently unavailable.";
                }
                return;
            }

            const query = new URLSearchParams({ mode: "overview", strict: "1" });
            if (workspace) query.set("workspace", workspace);
            overview = await request("/api/v1/console?" + query);
            const writable = overview.workspaces.filter(({ role }) => role !== "viewer");
            if (!writable.length) {
                status.textContent = "An Openstead workspace with deployment access is required.";
                return;
            }
            if (!writable.some(({ id }) => id === overview.selected)) return overviewFor(writable[0].id);
            if (overview.accessError) throw new Error(overview.accessError);
            options(field("project"), [{ id: "new", name: "Create a project" }, ...overview.projects], "new");
            options(field("workspace"), writable, overview.selected);
            options(field("region"), overview.catalog.regions.map(region => region.id === "auto"
                ? { ...region, name: "Automatic placement" } : region), "auto");
            if (field("plan") && overview.catalog.billingModel === "hobby_pro") {
                const { plans, defaults } = overview.catalog;
                options(field("plan"), plans
                    .filter(({ id }) => id === "free" || id === defaults.plan)
                    .sort((a, b) => Number(a.requiresPro) - Number(b.requiresPro))
                    .map(plan => ({ id: plan.id, name: plan.requiresPro
                        ? `Standard · ${plan.cpu} vCPU · ${plan.memoryMb} MB · Pro`
                        : `Starter · ${plan.cpu} vCPU · ${plan.memoryMb} MB` })), "free");
                root.querySelector("[data-openstead-capacity]").hidden = field("plan").disabled = !field("plan").options.length;
            }
            if (!overview.catalog.serviceTypes.some(({ id }) => id === kind)) {
                status.textContent = "This deployment type is unavailable in Openstead.";
                return;
            }
            const { capabilities } = await request("/api/v1/catalog");
            deploy.hidden = !(capabilities.deployments && capabilities.workerOnline);
            status.textContent = deploy.hidden
                ? "Deployments are currently unavailable. You can still save a draft."
                : "";
            const githubResult = overview.selected === returnWorkspace && returning.get("github");
            if (githubResult === "connected") status.textContent = [status.textContent, "GitHub connected."].filter(Boolean).join(" ");
            if (githubResult === "cancelled") status.textContent = [status.textContent, "GitHub connection cancelled."].filter(Boolean).join(" ");
            preferences();
            create.hidden = false;
            root.querySelector("[data-openstead-workspace]").hidden = writable.length === 1;
            for (const link of document.querySelectorAll("[data-openstead-resource-link]")) {
                const url = new URL(link.href);
                url.searchParams.set("workspace", overview.selected);
                link.href = url.href;
            }
            void displayPrice(overview.selected);
            if (github) void github.load(overview.selected, overview.workspace.role);
        } catch (failure) {
            if (failure.status !== 401) {
                status.textContent = "Deployment settings could not be loaded.";
                retry.hidden = false;
                throw failure;
            }
            status.textContent = "Sign in to continue.";
            signIn.hidden = false;
        }
    }

    async function run(callback) {
        if (loading) return;
        loading = true;
        error.hidden = true;
        root.setAttribute("aria-busy", "true");
        create.inert = signIn.inert = deployDraft.disabled = true;
        try {
            await callback();
        } catch (failure) {
            error.textContent = failure.message;
            error.hidden = false;
            error.focus();
        } finally {
            loading = false;
            root.removeAttribute("aria-busy");
            create.inert = signIn.inert = deployDraft.disabled = false;
            if (!create.hidden) preferences();
        }
    }

    signIn.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(signIn));
        signIn.elements.namedItem("password").value = "";
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", data);
            await overviewFor(returnWorkspace);
        });
    });
    async function reviewPrice(workspace) {
        if (overview.catalog.billingModel !== "hobby_pro") {
            const { plans, databasePlans, defaults } = overview.catalog;
            const planId = { postgres: "postgres-starter-2026-10", mysql: "mysql-free" }[kind] ?? defaults.plan;
            const plan = [...(plans ?? []), ...(databasePlans ?? [])].find(item => item.id === planId);
            const amount = kind === "static" ? 0 : plan?.usd;
            return typeof amount === "number"
                ? `Estimated base cost: ${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount)}/month. Additional usage may affect your bill.`
                : "A cost estimate is unavailable for this resource.";
        }

        const data = await request(`/api/v1/workspaces/${encodeURIComponent(workspace)}/billing`);
        const plan = data.plans?.find(item => item.id === data.plan);
        if (!plan) return "Check your workspace subscription for pricing.";
        const amount = plan.monthlyPrice == null ? "" : ` · ${new Intl.NumberFormat("en-US", {
            style: "currency", currency: plan.currency,
        }).format(Number(plan.monthlyPrice))}/month`;
        return `Workspace plan: ${plan.name}${amount}. Deployment is subject to its included limits.`;
    }

    function displayPrice(workspace) {
        const price = root.querySelector("[data-openstead-price]");
        price.textContent = "Loading pricing…";
        const check = ++priceCheck;
        void reviewPrice(workspace).then(value => {
            if (check === priceCheck) price.textContent = value;
        }, error => {
            if (check !== priceCheck) return;
            price.textContent = error.status === 403
                ? "Ask a workspace admin for the current plan and price."
                : "Pricing is unavailable. Check your workspace subscription before deploying.";
        });
    }

    deployDraft.addEventListener("click", () => {
        void run(async () => {
            const path = servicePath(tracking);
            if (!requestKeys.has(path)) requestKeys.set(path, crypto.randomUUID());
            const { deployment } = await post(path + "/deploys", {}, requestKeys.get(path));
            tracking.deploymentId = deployment.id;
            const url = new URL(location.href);
            url.searchParams.set("deployment", deployment.id);
            history.replaceState(history.state, "", url);
            deployDraft.hidden = true;
            status.textContent = "";
            watchDeployment(progress, { ...tracking, request });
        });
    });

    continueButton.addEventListener("click", showConfiguration);
    root.querySelector("[data-openstead-change-source]").addEventListener("click", () => {
        showSource();
        heading.focus();
    });
    const variableRows = root.querySelector("[data-openstead-variables]");
    const addVariable = root.querySelector("[data-openstead-add-variable]");
    addVariable?.addEventListener("click", () => {
        const row = root.querySelector("[data-openstead-variable-template]").content.firstElementChild.cloneNode(true);
        variableRows.append(row);
        addVariable.disabled = variableRows.children.length >= 100;
        row.querySelector("[data-variable-remove]").addEventListener("click", () => {
            row.remove();
            addVariable.disabled = false;
            addVariable.focus();
        });
        row.querySelector("[data-variable-key]").focus();
    });
    create.addEventListener("invalid", event => {
        const details = event.target.closest("details");
        if (details) details.open = true;
    }, true);
    retry.addEventListener("click", () => { void run(() => overviewFor(requestedWorkspace)); });
    field("workspace").addEventListener("change", () => {
        void run(() => overviewFor(field("workspace").value));
    });
    field("name").addEventListener("input", preferences);
    for (const name of ["project", "sourceType"]) field(name)?.addEventListener("change", preferences);
    create.addEventListener("submit", event => {
        event.preventDefault();
        if (!configuring || loading || draft.disabled) return;
        const form = Object.fromEntries(new FormData(create));
        const launch = event.submitter?.value === "deploy" && !deploy.hidden;
        const variables = Array.from(variableRows?.children ?? [], row => ({
            key: row.querySelector("[data-variable-key]").value,
            value: row.querySelector("[data-variable-value]").value,
        }));
        if (form.sourceType === "github" && !github.source) return;
        const workspace = "/api/v1/workspaces/" + encodeURIComponent(overview.selected);
        const githubSource = form.sourceType === "github" ? github.source : null;
        draft.disabled = deploy.disabled = true;

        async function save(collection, payload) {
            const requestPath = workspace + "/" + collection;
            const bytes = new TextEncoder().encode(JSON.stringify([requestPath, payload]));
            const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).join(",");
            if (!requestKeys.has(fingerprint)) requestKeys.set(fingerprint, crypto.randomUUID());
            return post(requestPath, payload, requestKeys.get(fingerprint));
        }

        void run(async () => {
            const name = form.name.trim();
            let { project: projectId, environment: environmentId } = form;
            if (projectId === "new") {
                const { project } = await save("projects", { name: form.projectName?.trim() || name });
                projectId = project.id;
                environmentId = project.environments[0].id;
                overview.projects.push(project);
                field("project").add(new Option(project.name, projectId));
                field("project").value = projectId;
            }
            const configuration = { region: form.region };
            if (kind === "cron") configuration.schedule = form.schedule.trim();
            if (form.port) configuration.port = Number(form.port);
            if (form.plan) configuration.plan = form.plan;
            for (const key of ["rootDirectory", "buildCommand", "startCommand"]) {
                if (form[key]?.trim()) configuration[key] = form[key].trim();
            }
            if (form.publishDirectory?.trim()) configuration.publishDirectory = form.publishDirectory.trim();
            if (hasSource) {
                if (form.sourceType === "image") {
                    Object.assign(configuration, { sourceType: "image", image: form.image.trim(), buildMethod: "image" });
                } else {
                    const source = form.sourceType === "github" ? githubSource
                        : { repository: form.repository.trim(), branch: form.branch.trim() || "main" };
                    Object.assign(configuration, { sourceType: "repository", ...source });
                }
            }
            const { service } = await save("services", {
                projectId, environmentId, name, kind, configuration, variables, deploy: launch,
            });
            variableRows?.replaceChildren();
            requestKeys.clear();
            showService(service, overview.selected);
        });
    });
    void run(() => overviewFor(returnWorkspace));
}

const installed = new WeakSet();
function installOnboarding() {
    const page = document.querySelector("[data-openstead-managed]");
    if (!page || installed.has(page)) return;
    installed.add(page);
    install(page);
}

installOnboarding();
document.addEventListener("livewire:navigated", installOnboarding);
