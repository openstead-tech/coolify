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
    const retry = root.querySelector("[data-openstead-managed-retry]");
    const finished = root.querySelector("[data-openstead-managed-finished]");
    const field = name => create.elements.namedItem(name);
    const draft = field("intent")[0];
    const deploy = field("intent")[1];
    let overview;
    let loading = false;
    let requestedWorkspace;
    let lastSuggestedName = "";
    const requestKeys = new Map();
    const githubRoot = root.querySelector("[data-github-picker]");
    const github = githubRoot && githubPicker(githubRoot, { request, post, kind, onChange: preferences });
    const returning = new URLSearchParams(location.search);
    const returnWorkspace = returning.get("github") ? returning.get("workspace") : "";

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
            root.querySelectorAll("[data-repository]").forEach(node => { node.hidden = source !== "repository"; });
            root.querySelector("[data-image]").hidden = source !== "image";
            field("repository").required = source === "repository";
            field("repository").disabled = field("branch").disabled = source !== "repository";
            field("image").required = source === "image";
            field("image").disabled = source !== "image";
        }
        if (source === "github" && github.source && (!field("name").value || field("name").value === lastSuggestedName)) {
            const repository = github.source.repository.split("/").filter(Boolean).at(-1) ?? "";
            lastSuggestedName = repository.replace(/\.git$/i, "").toLowerCase()
                .replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
            field("name").value = lastSuggestedName;
        }
        draft.disabled = loading || (!newProject && !environments.length) || (source === "github" && !github.source);
        deploy.disabled = draft.disabled;
    }

    async function overviewFor(workspace = "") {
        requestedWorkspace = workspace;
        signIn.hidden = true;
        create.hidden = true;
        retry.hidden = true;
        status.textContent = "Loading deployment settings…";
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
            options(field("project"), [{ id: "new", name: "Create a project" }, ...overview.projects], field("project").value);
            options(field("workspace"), writable, overview.selected);
            options(field("region"), overview.catalog.regions.map(region => region.id === "auto"
                ? { ...region, name: "Automatic placement" } : region), field("region").value);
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
        create.inert = signIn.inert = true;
        try {
            await callback();
        } catch (failure) {
            error.textContent = failure.message;
            error.hidden = false;
            error.focus();
        } finally {
            loading = false;
            root.removeAttribute("aria-busy");
            create.inert = signIn.inert = false;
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
    retry.addEventListener("click", () => { void run(() => overviewFor(requestedWorkspace)); });
    field("workspace").addEventListener("change", () => {
        void run(() => overviewFor(field("workspace").value));
    });
    for (const name of ["project", "sourceType"]) field(name)?.addEventListener("change", preferences);
    create.addEventListener("submit", event => {
        event.preventDefault();
        const form = Object.fromEntries(new FormData(create));
        const launch = event.submitter?.value === "deploy" && !deploy.hidden;
        if (form.sourceType === "github" && !github.source) return;
        const workspace = "/api/v1/workspaces/" + encodeURIComponent(overview.selected);
        const githubSource = form.sourceType === "github" ? github.source : null;
        draft.disabled = deploy.disabled = true;

        function save(collection, payload) {
            const requestPath = workspace + "/" + collection;
            const fingerprint = JSON.stringify([requestPath, payload]);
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
                projectId, environmentId, name, kind, configuration, deploy: launch,
            });
            create.hidden = true;
            finished.hidden = false;
            status.textContent = launch
                ? `Deployment queued for ${service.name}.`
                : `Saved ${service.name} as a draft in Openstead.`;
        });
    });
    void run(() => overviewFor(returnWorkspace));
}

const page = document.querySelector("[data-openstead-managed]");
if (page) install(page);
