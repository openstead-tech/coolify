import { post, recordId, request } from "./openstead-api.js";

const cardClass = "group flex min-h-24 min-w-0 flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent dark:border-white/10 dark:bg-panel dark:hover:border-accent";
const attentionStates = new Set(["failed", "suspended", "needs_attention", "unavailable", "unhealthy", "degraded"]);
const serviceStatus = service => service.displayStatus || service.status || "draft";
const serviceCount = count => count + (count === 1 ? " service" : " services");

function serviceURL(workspace, service) {
    return "/onboarding?" + new URLSearchParams({ step: "openstead-service", workspace, service });
}

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function link(label, href, className = "button") {
    const node = element("a", label, className);
    node.href = href;
    return node;
}

function deploymentLink(params) {
    return "/onboarding?" + new URLSearchParams({ step: "openstead-deploy", ...params });
}

function httpLink(value) {
    if (typeof value !== "string") return null;
    try {
        const url = new URL(value);
        return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch {
        return null;
    }
}

function groupProjects(projects, services) {
    const grouped = new Map(projects.map(project => [project.id, { project, services: [] }]));
    const unassigned = [];
    for (const service of services) {
        const group = grouped.get(service.projectId);
        (group?.services ?? unassigned).push(service);
    }
    return { groups: [...grouped.values()], unassigned };
}

function install(root) {
    const find = name => root.querySelector(`[data-project-${name}]`);
    const list = find("list");
    const status = find("status");
    const error = find("error");
    const retry = find("retry");
    const workspace = find("workspace");
    const search = find("search");
    const clearSearch = find("search-clear");
    const login = find("login");
    const create = find("create");
    const dialog = find("dialog");
    const createError = find("create-error");
    const newProject = find("new");
    const queryContext = new URLSearchParams(location.search);
    const initialWorkspace = queryContext.get("workspace");
    const projectURL = id => "/projects?" + new URLSearchParams({ workspace: overview.selected, ...(id && { project: id }) });
    let requestedWorkspace = recordId.test(initialWorkspace) ? initialWorkspace : "";
    let overview;
    let busy = false;
    let createAttempt;

    function render() {
        const query = search.value.trim().toLowerCase();
        clearSearch.hidden = !search.value;
        const { groups, unassigned } = groupProjects(overview.projects, overview.services);
        const cards = element("ul", "", "grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4");
        const icon = find("card-icon").content.firstElementChild;
        for (const { project, services } of groups) {
            const matchesProject = [project.name, project.description].some(value => value?.toLowerCase().includes(query));
            const matchesService = services.filter(service => service.name.toLowerCase().includes(query));
            if (query && !matchesProject && !matchesService.length) continue;

            const item = element("li", "", "min-w-0");
            const card = link("", projectURL(project.id), cardClass);
            const heading = element("div", "", "flex min-w-0 items-center gap-3");
            const title = element("h3", project.name, "min-w-0 truncate text-sm! font-semibold! text-black group-hover:underline dark:text-fg");
            heading.append(icon.cloneNode(true), title);
            const meta = element("div", "", "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500 dark:text-fg-dim");
            meta.append(element("span", serviceCount(services.length)));
            const attention = services.filter(service => attentionStates.has(serviceStatus(service))).length;
            if (attention) meta.append(element("span", attention === 1 ? "1 needs attention" : attention + " need attention", "font-medium text-amber-700 dark:text-amber-300"));
            card.append(heading);
            if (query && !matchesProject) {
                card.append(element("p", matchesService.map(service => service.name).join(", "),
                    "truncate text-xs text-neutral-500 dark:text-fg-dim"));
            }
            card.append(meta);
            item.append(card);
            cards.append(item);
        }
        list.replaceChildren();
        if (cards.children.length) list.append(cards);
        const matchingUnassigned = unassigned.filter(service => service.name.toLowerCase().includes(query));
        if (matchingUnassigned.length) {
            const section = element("section", "", "space-y-2");
            section.append(element("h3", "Unassigned services", "text-sm! font-semibold!"));
            const rows = element("ul", "", "divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-panel");
            for (const service of matchingUnassigned) {
                const item = element("li");
                const row = link("", serviceURL(overview.selected, service.id), "flex min-w-0 items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-sm hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-accent dark:hover:bg-white/5");
                const kind = overview.catalog.serviceTypes.find(({ id }) => id === service.kind)?.name ?? service.kind;
                const meta = element("span", kind, "text-right text-xs text-neutral-500 dark:text-fg-dim");
                const url = httpLink(service.url);
                if (url) meta.append(element("span", new URL(url).host, "block break-all"));
                row.append(element("span", service.name, "truncate font-medium"), meta);
                item.append(row);
                rows.append(item);
            }
            section.append(rows);
            list.append(section);
        }
        if (!list.children.length) list.append(element("p", query ? "No matching projects or services." : "No projects or services yet.", "py-3 text-sm text-neutral-500 dark:text-fg-dim"));
    }

    async function load(id = requestedWorkspace) {
        requestedWorkspace = id;
        status.textContent = "";
        const placeholder = find("loading");
        placeholder.hidden = false;
        retry.hidden = true;
        login.hidden = true;
        find("toolbar").hidden = find("actions").hidden = find("canvas").hidden = find("trial").hidden = true;
        if (dialog.open) dialog.close();
        list.replaceChildren();
        try {
            const query = new URLSearchParams({ mode: "overview", strict: "1" });
            if (id) query.set("workspace", id);
            overview = await request("/api/v1/console?" + query);
            workspace.replaceChildren(...overview.workspaces.map(item => new Option(item.name, item.id)));
            workspace.value = overview.selected;
            find("toolbar").hidden = !overview.workspaces.length;
            find("workspace-field").hidden = overview.workspaces.length < 2 || !!document.querySelector("[data-openstead-workspace-switcher]");
            search.disabled = !overview.workspace || !!overview.accessError;
            const title = root.querySelector("#openstead-projects-title a");
            if (title && overview.selected) title.href = "/projects?" + new URLSearchParams({ workspace: overview.selected });
            if (overview.accessError || !overview.workspace) {
                status.textContent = overview.accessError || "No Openstead workspace is available for this account.";
                return;
            }
            status.textContent = "";
            const canvas = find("canvas");
            const canvasURL = new URL(canvas.querySelector("a").href);
            canvasURL.search = new URLSearchParams({
                workspace: overview.selected,
                ...(canvas.dataset.from === "projects" && { from: "projects" }),
            });
            canvas.querySelector("a").href = canvasURL.toString();
            canvas.hidden = false;
            find("actions").hidden = overview.workspace.role === "viewer";
            const importRepository = find("import");
            importRepository.href = deploymentLink({ workspace: overview.selected, resource: "web", source: "github" });
            importRepository.hidden = overview.projects.length > 0;
            const trial = overview.workspace.entitlements?.trial;
            if (trial?.active) {
                find("trial-status").textContent = trial.status === "limited"
                    ? "Limited Trial · Upgrade to keep Pro services online."
                    : "Pro Trial · Upgrade to keep Pro services online.";
                const billing = find("trial-billing");
                billing.href = "/onboarding?" + new URLSearchParams({ step: "openstead-workspace",
                    workspace: overview.selected, tab: "billing" });
                billing.textContent = trial.status === "limited" ? "Unlock Full Trial" : "View trial";
                billing.hidden = !["owner", "admin"].includes(overview.workspace.role);
                find("trial").hidden = false;
            }
            render();
            if (queryContext.get("create") === "project" && !find("actions").hidden) dialog.showModal();
        } catch (failure) {
            status.textContent = failure.status === 401 ? "Sign in to your Openstead workspace." : "";
            login.hidden = failure.status !== 401;
            if (failure.status !== 401) {
                retry.hidden = false;
                throw failure;
            }
        } finally {
            placeholder.hidden = true;
        }
    }

    async function run(callback) {
        if (busy) return;
        busy = true;
        error.hidden = createError.hidden = true;
        root.setAttribute("aria-busy", "true");
        workspace.disabled = true;
        login.inert = create.inert = true;
        newProject.disabled = true;
        try {
            await callback();
        } catch (failure) {
            const output = dialog.open ? createError : error;
            output.textContent = failure.message;
            output.hidden = false;
        } finally {
            busy = false;
            root.removeAttribute("aria-busy");
            workspace.disabled = false;
            login.inert = create.inert = false;
            newProject.disabled = false;
        }
    }

    retry.addEventListener("click", () => void run(() => load()));
    function resetSearch() {
        search.value = "";
        render();
        search.focus();
    }

    search.addEventListener("input", render);
    search.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !search.value) return;
        event.stopPropagation();
        resetSearch();
    });
    clearSearch.addEventListener("click", resetSearch);
    workspace.addEventListener("change", () => {
        const url = new URL(location.href);
        url.searchParams.set("workspace", workspace.value);
        history.replaceState(history.state, "", url);
        search.value = "";
        createAttempt = null;
        void run(() => load(workspace.value));
    });
    login.addEventListener("submit", event => {
        event.preventDefault();
        const credentials = Object.fromEntries(new FormData(login));
        login.elements.password.value = "";
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", credentials);
            await load();
        });
    });
    newProject.addEventListener("click", () => {
        createError.hidden = true;
        dialog.showModal();
    });
    find("cancel").addEventListener("click", () => { if (!busy) dialog.close(); });
    dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
    dialog.addEventListener("close", () => create.reset());
    create.addEventListener("submit", event => {
        event.preventDefault();
        const payload = { name: create.elements.name.value.trim(), description: create.elements.description.value.trim() };
        const key = JSON.stringify([overview.selected, payload]);
        if (createAttempt?.key !== key) createAttempt = { key, id: crypto.randomUUID() };
        void run(async () => {
            const { project } = await post(`/api/v1/workspaces/${overview.selected}/projects`, payload, createAttempt.id);
            location.assign(projectURL(project.id));
        });
    });
    void run(() => load());
    return () => void run(() => load());
}

const installed = new WeakMap();
function installProjects() {
    const root = document.querySelector("[data-openstead-projects]");
    if (root && !installed.has(root)) installed.set(root, install(root));
}

installProjects();
document.addEventListener("livewire:navigated", installProjects);
window.addEventListener("pageshow", event => {
    if (event.persisted) installed.get(document.querySelector("[data-openstead-projects]"))?.();
});
