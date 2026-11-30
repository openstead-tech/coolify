import { mutate, post, recordId, request } from "./openstead-api.js";

import { field, form } from "./openstead-ui.js";

const panelClass = "rounded-xl border border-neutral-200 dark:border-white/10";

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
    const login = find("login");
    const create = find("create");
    const dialog = find("dialog");
    const createError = find("create-error");
    const newProject = find("new");
    const queryContext = new URLSearchParams(location.search);
    const initialWorkspace = queryContext.get("workspace");
    const projectContext = queryContext.get("project");
    const projectURL = id => "/projects?" + new URLSearchParams({ workspace: overview.selected, ...(id && { project: id }) });
    let requestedWorkspace = recordId.test(initialWorkspace) ? initialWorkspace : "";
    let overview;
    let busy = false;
    let createAttempt;

    function serviceRows(services) {
        const rows = element("ul", "", "overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-white/10 dark:bg-white/[0.05]");
        for (const service of services) {
            const row = element("li", "", "group relative flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2.5 last:border-b-0 hover:bg-neutral-50 dark:border-white/[0.07] dark:hover:bg-white/[0.025]");
            const params = new URLSearchParams({ step: "openstead-service", workspace: overview.selected, service: service.id });
            const path = "/onboarding?" + params;
            const info = element("div", "", "min-w-0");
            const type = overview.catalog.serviceTypes.find(({ id }) => id === service.kind)?.name ?? service.kind;
            const state = (service.displayStatus || service.status).replaceAll("_", " ");
            const resourceLink = link("", path, "absolute inset-0 rounded-lg");
            resourceLink.setAttribute("aria-label", "Open " + service.name);
            row.append(resourceLink);
            info.append(element("p", service.name, "truncate text-[13px] font-semibold text-black group-hover:underline dark:text-fg"),
                element("p", type, "text-[11px] text-neutral-500 dark:text-fg-faint"));
            const meta = element("div", "", "flex min-w-0 flex-wrap items-center gap-3 text-xs");
            const status = element("span", "", "inline-flex items-center gap-1.5");
            status.append(element("span", "", "size-1.5 rounded-full " +
                (["ready", "live"].includes(state) ? "bg-emerald-500" : state === "failed" ? "bg-red-500" : "bg-neutral-400")),
                element("span", state, "capitalize"));
            meta.append(status);
            const url = httpLink(service.url);
            if (url) {
                const domain = link(new URL(url).host, url, "relative z-10 truncate text-neutral-500 hover:underline dark:text-fg-dim");
                domain.target = "_blank";
                domain.rel = "noopener noreferrer";
                meta.append(domain);
            }
            row.append(info, meta);
            rows.append(row);
        }
        return rows;
    }

    function groupBody(group, services) {
        const body = element("div", "", "space-y-3 border-t border-neutral-200 px-4 py-3 dark:border-white/10");
        const environments = group.project?.environments ?? [];
        const byEnvironment = new Map(environments.map(({ id }) => [id, []]));
        const withoutEnvironment = [];
        for (const service of services) {
            (byEnvironment.get(service.environmentId) ?? withoutEnvironment).push(service);
        }
        for (const env of environments) {
            const entries = byEnvironment.get(env.id);
            const header = element("header", "", "flex flex-wrap items-center justify-between gap-2");
            header.append(element("h3", env.name, "text-sm font-semibold"));
            if (overview.workspace.role !== "viewer" && (!env.protected || ["owner", "admin"].includes(overview.workspace.role))) {
                header.append(link("New Resource", deploymentLink({
                    workspace: overview.selected, project: group.project.id, environment: env.id,
                }), "button button-highlighted"));
            }
            body.append(header, entries.length ? serviceRows(entries)
                : element("p", "No resources yet.", "text-sm text-neutral-500"));
        }
        if (withoutEnvironment.length) {
            if (group.project) body.append(element("h3", "No environment", "text-sm font-semibold"));
            body.append(serviceRows(withoutEnvironment));
        }
        if (!services.length && !environments.length) body.append(element("p", "No resources yet.", "text-sm text-neutral-500"));
        return body;
    }

    function render(focusProject) {
        const openGroups = new Set([...list.querySelectorAll("details[open]")].map(node => node.dataset.group));
        list.replaceChildren();
        const query = search.value.trim().toLowerCase();
        const { groups, unassigned } = groupProjects(overview.projects, overview.services);
        if (projectContext) {
            const group = groups.find(({ project }) => project.id === projectContext);
            const heading = root.querySelector("h1");
            if (!group) {
                if (heading) heading.textContent = "Project unavailable";
                list.append(element("p", "This project is unavailable in the selected workspace."));
                return;
            }
            if (heading) heading.textContent = group.project.name;
            if (group.project.description) list.append(element("p", group.project.description, "text-sm text-neutral-500"));
            const services = group.services.filter(service => service.name.toLowerCase().includes(query));
            list.append(groupBody(group, services));
            if (overview.workspace.role !== "viewer") {
                const settings = element("details", "", "application-settings-section p-3");
                settings.append(element("summary", "Project Settings", "cursor-pointer text-sm font-semibold"), form([
                    field("name", "Name", { value: group.project.name, required: true }),
                    field("description", "Description", { value: group.project.description }),
                ], "Save", data => void run(async () => {
                    const { project } = await mutate("PATCH", `/api/v1/workspaces/${overview.selected}/projects/${group.project.id}`, data);
                    Object.assign(group.project, project);
                    status.textContent = "Project saved.";
                    render();
                })));
                const newEnvironment = element("details", "", "application-settings-section p-3");
                newEnvironment.append(element("summary", "New Environment", "cursor-pointer text-sm font-semibold"), form([
                    field("name", "Name", { required: true }),
                ], "Create environment", data => void run(async () => {
                    const { environment } = await post(`/api/v1/workspaces/${overview.selected}/environments`,
                        { projectId: group.project.id, name: data.name }, crypto.randomUUID());
                    group.project.environments.push(environment);
                    status.textContent = "Environment created.";
                    render();
                })));
                if (["owner", "admin"].includes(overview.workspace.role)) {
                    settings.append(form([field("confirm", "Type " + group.project.name + " to confirm deletion", { required: true })],
                        "Delete project", data => void run(async () => {
                            if (data.confirm !== group.project.name) throw new Error("Type the project name to confirm deletion.");
                            await mutate("DELETE", `/api/v1/workspaces/${overview.selected}/projects/${group.project.id}`, data);
                            location.assign(projectURL());
                        })));
                }
                list.append(settings, newEnvironment);
            }
            return;
        }
        if (unassigned.length) groups.push({ project: null, services: unassigned });
        for (const group of groups) {
            const project = group.project;
            const id = project?.id ?? "unassigned";
            const name = project?.name ?? "Unassigned services";
            const matchesGroup = name.toLowerCase().includes(query);
            const services = matchesGroup ? group.services : group.services.filter(service =>
                service.name.toLowerCase().includes(query));
            if (!matchesGroup && !services.length) continue;

            const detail = element("details", "", panelClass);
            detail.dataset.group = id;
            detail.open = !!query || openGroups.has(id) || id === focusProject || !project;
            const summary = element("summary", "", "cursor-pointer px-4 py-3 font-semibold");
            summary.append(element("span", name), element("span",
                `${services.length} ${services.length === 1 ? "service" : "services"}`,
                "ml-2 text-sm font-normal text-neutral-500 dark:text-fg-dim"));
            const body = groupBody(group, services);
            if (project) body.prepend(link("Open project", projectURL(id)));
            if (project?.description) body.prepend(element("p", project.description, "text-sm text-neutral-500"));
            detail.append(summary, body);
            list.append(detail);
            if (id === focusProject) summary.focus();
        }
        if (!list.children.length) list.append(element("p", query ? "No matching projects or services." : "No projects or services yet.", "py-3 text-sm"));
    }

    async function load(id = requestedWorkspace) {
        requestedWorkspace = id;
        status.textContent = "Loading projects…";
        retry.hidden = true;
        login.hidden = true;
        find("toolbar").hidden = find("actions").hidden = find("canvas").hidden = true;
        if (dialog.open) dialog.close();
        list.replaceChildren();
        try {
            const query = new URLSearchParams({ mode: "overview", strict: "1" });
            if (id) query.set("workspace", id);
            overview = await request("/api/v1/console?" + query);
            workspace.replaceChildren(...overview.workspaces.map(item => new Option(item.name, item.id)));
            workspace.value = overview.selected;
            find("toolbar").hidden = !overview.workspaces.length;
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
                ...(projectContext && { project: projectContext }),
                ...(canvas.dataset.from === "projects" && { from: "projects" }),
            });
            canvas.querySelector("a").href = canvasURL.toString();
            canvas.hidden = false;
            const back = find("back");
            back.href = projectURL();
            back.hidden = !projectContext;
            find("actions").hidden = !!projectContext || overview.workspace.role === "viewer";
            render();
            if (queryContext.get("create") === "project" && !find("actions").hidden) dialog.showModal();
        } catch (failure) {
            status.textContent = failure.status === 401 ? "Sign in to your Openstead workspace." : "";
            login.hidden = failure.status !== 401;
            if (failure.status !== 401) {
                retry.hidden = false;
                throw failure;
            }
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
    search.addEventListener("input", () => render());
    workspace.addEventListener("change", () => {
        const url = new URL(location.href);
        url.searchParams.set("workspace", workspace.value);
        if (projectContext) {
            url.searchParams.delete("project");
            location.assign(url);
            return;
        }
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
