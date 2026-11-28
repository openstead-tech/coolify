// Keep the managed flow on the Openstead browser session, distinct from
// Coolify's self-hosted team and server credentials.
const api = "/openstead-api";
const databases = new Set(["postgres", "mysql", "redis"]);
const supported = new Set(["web", "static", ...databases]);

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
    const dialog = root.querySelector("dialog");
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

    function preferences() {
        const project = overview?.projects.find(({ id }) => id === field("project").value);
        const environments = project?.environments ?? [];
        const newProject = field("project").value === "new";
        root.querySelector("[data-new-project]").hidden = !newProject;
        field("projectName").required = newProject;
        root.querySelector("[data-environment]").hidden = newProject;
        field("environment").required = !newProject;
        options(field("environment"), environments, field("environment").value);
        const source = !databases.has(field("kind").value);
        const staticSite = field("kind").value === "static";
        if (staticSite) field("sourceType").value = "repository";
        field("sourceType").options[1].disabled = staticSite;
        const image = source && field("sourceType").value === "image";
        root.querySelector("[data-source-fields]").hidden = !source;
        root.querySelectorAll("[data-repository]").forEach(node => node.hidden = image);
        root.querySelector("[data-image]").hidden = !image;
        field("repository").required = source && !image;
        field("image").required = image;
        draft.disabled = loading || (!newProject && !environments.length) || !field("kind").value;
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
            options(field("kind"), overview.catalog.serviceTypes.filter(({ id }) => supported.has(id)), field("kind").value);
            const { capabilities } = await request("/api/v1/catalog");
            deploy.hidden = !(capabilities.deployments && capabilities.workerOnline);
            status.textContent = deploy.hidden
                ? "You can save a draft. The Openstead deployment worker is currently unavailable."
                : "Openstead assigns a managed host in the selected location.";
            preferences();
            create.hidden = false;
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
        dialog.setAttribute("aria-busy", "true");
        try {
            await callback();
        } catch (failure) {
            error.textContent = failure.message;
            error.hidden = false;
        } finally {
            loading = false;
            dialog.removeAttribute("aria-busy");
            if (!create.hidden) preferences();
        }
    }

    function open() {
        if (dialog.open) return;
        dialog.showModal();
        void run(() => overviewFor());
    }

    root.querySelector("[data-openstead-managed-open]").addEventListener("click", open);
    root.querySelector("[data-openstead-managed-close]").addEventListener("click", () => dialog.close());
    signIn.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(signIn));
        signIn.reset();
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", data);
            await overviewFor();
        });
    });
    field("workspace").addEventListener("change", () => {
        void run(() => overviewFor(field("workspace").value));
    });
    for (const name of ["project", "kind", "sourceType"]) field(name).addEventListener("change", preferences);
    create.addEventListener("submit", event => {
        event.preventDefault();
        const form = Object.fromEntries(new FormData(create));
        const launch = event.submitter?.value === "deploy" && !deploy.hidden;
        const signature = JSON.stringify([form, launch]);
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
            if (!databases.has(form.kind)) {
                const image = form.kind !== "static" && form.sourceType === "image";
                Object.assign(configuration, image
                    ? { sourceType: "image", image: form.image.trim(), buildMethod: "image" }
                    : { sourceType: "repository", repository: form.repository.trim(), branch: form.branch.trim() || "main" });
            }
            const { service } = await post(workspace + "/services", {
                projectId, environmentId, name: form.name.trim(), kind: form.kind, configuration, deploy: launch,
            }, current.serviceKey);
            create.hidden = true;
            attempt = null;
            status.textContent = launch
                ? `Deployment queued for ${service.name}.`
                : `Saved ${service.name} as a draft in Openstead.`;
        });
    });
    open();
}

document.addEventListener("click", event => {
    const trigger = event.target instanceof Element && event.target.closest("[data-openstead-managed-open]");
    const root = trigger && trigger.closest("[data-openstead-managed]");
    if (!root || root.dataset.bound) return;
    root.dataset.bound = "true";
    install(root);
});
