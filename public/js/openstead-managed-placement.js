import { githubPicker } from "./openstead-github-picker.js";

// Keep the managed flow on the Openstead browser session, distinct from
// Coolify's self-hosted team and server credentials.
const api = "/openstead-api";
const databases = new Set(["postgres", "mysql", "redis"]);

class RequestError extends Error {
    constructor(status, body) {
        super(body?.errors?.map(({ message }) => message).filter(Boolean).join(" ") || "Openstead could not complete the request.");
        this.status = status;
    }
}

async function request(path, options) {
    const response = await fetch(api + path, { ...options, credentials: "same-origin", cache: "no-store" });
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
    const field = name => create.elements.namedItem(name);
    const draft = field("intent")[0];
    const deploy = field("intent")[1];
    let overview;
    let loading = false;
    let attempt;
    const githubRoot = root.querySelector("[data-github-picker]");
    const github = githubRoot && githubPicker(githubRoot, { request, post, kind, onChange: preferences });
    const returning = new URLSearchParams(location.search);
    const returnWorkspace = returning.get("github") ? returning.get("workspace") : "";

    function preferences() {
        const project = overview?.projects.find(({ id }) => id === field("project").value);
        const environments = project?.environments ?? [];
        const newProject = field("project").value === "new";
        root.querySelector("[data-new-project]").hidden = !newProject;
        field("projectName").required = newProject;
        root.querySelector("[data-environment]").hidden = newProject;
        field("environment").required = !newProject;
        options(field("environment"), environments, field("environment").value);
        const source = field("sourceType")?.value;
        if (hasSource) {
            githubRoot.hidden = source !== "github";
            root.querySelectorAll("[data-repository]").forEach(node => { node.hidden = source !== "repository"; });
            root.querySelector("[data-image]").hidden = source !== "image";
            field("repository").required = source === "repository";
            field("repository").disabled = field("branch").disabled = source !== "repository";
            field("image").required = source === "image";
            field("image").disabled = source !== "image";
        }
        draft.disabled = loading || (!newProject && !environments.length) || (source === "github" && !github.source);
        deploy.disabled = draft.disabled;
    }

    async function overviewFor(workspace = "") {
        signIn.hidden = true;
        create.hidden = true;
        status.textContent = "Loading Openstead placement options…";
        try {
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
            options(field("workspace"), writable, overview.selected);
            options(field("project"), [...overview.projects, { id: "new", name: "Create a project" }], field("project").value);
            options(field("region"), overview.catalog.regions.map(region => region.id === "auto"
                ? { ...region, name: "Automatic placement" } : region), field("region").value);
            if (!overview.catalog.serviceTypes.some(({ id }) => id === kind)) {
                status.textContent = "This deployment type is unavailable in Openstead.";
                return;
            }
            const { capabilities } = await request("/api/v1/catalog");
            deploy.hidden = !(capabilities.deployments && capabilities.workerOnline);
            status.textContent = deploy.hidden
                ? "You can save a draft. The Openstead deployment worker is currently unavailable."
                : "Openstead assigns a managed host in the selected location.";
            const githubResult = overview.selected === returnWorkspace && returning.get("github");
            if (githubResult === "connected") status.textContent += " GitHub connected.";
            if (githubResult === "cancelled") status.textContent += " GitHub connection cancelled.";
            preferences();
            create.hidden = false;
            if (github) void github.load(overview.selected, overview.workspace.role);
        } catch (failure) {
            if (failure.status !== 401) throw failure;
            status.textContent = "Sign in with your Openstead account.";
            signIn.hidden = false;
        }
    }

    async function run(callback) {
        if (loading) return;
        loading = true;
        error.hidden = true;
        root.setAttribute("aria-busy", "true");
        try {
            await callback();
        } catch (failure) {
            error.textContent = failure.message;
            error.hidden = false;
        } finally {
            loading = false;
            root.removeAttribute("aria-busy");
            if (!create.hidden) preferences();
        }
    }

    signIn.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(signIn));
        signIn.reset();
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", data);
            await overviewFor(returnWorkspace);
        });
    });
    field("workspace").addEventListener("change", () => {
        void run(() => overviewFor(field("workspace").value));
    });
    for (const name of ["project", "sourceType"]) field(name)?.addEventListener("change", preferences);
    create.addEventListener("submit", event => {
        event.preventDefault();
        const form = Object.fromEntries(new FormData(create));
        const launch = event.submitter?.value === "deploy" && !deploy.hidden;
        if (form.sourceType === "github" && !github.source) return;
        const signature = JSON.stringify([form, launch, form.sourceType === "github" ? github.source : null]);
        if (attempt?.signature !== signature) attempt = {
            signature, projectKey: crypto.randomUUID(), serviceKey: crypto.randomUUID(),
        };
        const current = attempt;
        const workspace = "/api/v1/workspaces/" + encodeURIComponent(overview.selected);
        draft.disabled = deploy.disabled = true;

        void run(async () => {
            let { project: projectId, environment: environmentId } = form;
            if (projectId === "new") {
                const { project } = await post(workspace + "/projects", { name: form.projectName.trim() }, current.projectKey);
                projectId = project.id;
                environmentId = project.environments[0].id;
            }
            const configuration = { region: form.region };
            if (kind === "cron") configuration.schedule = form.schedule.trim();
            if (form.port) configuration.port = Number(form.port);
            if (form.publishDirectory?.trim()) configuration.publishDirectory = form.publishDirectory.trim();
            if (hasSource) {
                if (form.sourceType === "github" && !github.source) throw new Error("Select a GitHub repository and branch.");
                if (form.sourceType === "image") {
                    Object.assign(configuration, { sourceType: "image", image: form.image.trim(), buildMethod: "image" });
                } else {
                    const source = form.sourceType === "github" ? github.source
                        : { repository: form.repository.trim(), branch: form.branch.trim() || "main" };
                    Object.assign(configuration, { sourceType: "repository", ...source });
                }
            }
            const { service } = await post(workspace + "/services", {
                projectId, environmentId, name: form.name.trim(), kind, configuration, deploy: launch,
            }, current.serviceKey);
            create.hidden = true;
            attempt = null;
            status.textContent = launch
                ? `Deployment queued for ${service.name}.`
                : `Saved ${service.name} as a draft in Openstead.`;
        });
    });
    void run(() => overviewFor(returnWorkspace));
}

const page = document.querySelector("[data-openstead-managed]");
if (page) install(page);
