import { mutate, post, recordId, request } from "./openstead-api.js";
import { watchDeployment } from "./openstead-deployment-progress.js";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const bytes = value => `${number.format(value / 1024 ** 2)} MiB`;
const databases = new Set(["postgres", "mysql", "redis"]);
const website = new Set(["web", "static"]);
const createElement = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
};

function urlFor(path, params) {
    return path + "?" + new URLSearchParams(params);
}

function link(text, href) {
    const node = createElement("a", text, "button");
    node.href = href;
    return node;
}

function button(text, callback, options = {}) {
    const node = createElement("button", text, options.primary ? "button button-highlighted" : "button");
    node.type = options.submit ? "submit" : "button";
    if (callback) node.addEventListener("click", callback);
    return node;
}

function field(name, label, { value = "", type = "text", options, required = false } = {}) {
    const node = createElement("label", label, "block text-sm");
    const control = createElement(options ? "select" : type === "textarea" ? "textarea" : "input", null, "input w-full");
    control.name = name;
    if (options) for (const [value, label] of options) control.add(new Option(label, value));
    else if (type !== "textarea") control.type = type;
    if (type === "password") control.autocomplete = "off";
    control.value = value ?? "";
    control.required = required;
    node.append(control);
    return node;
}

function form(fields, label, submit) {
    const node = createElement("form", null, "space-y-3");
    node.append(...fields, button(label, null, { primary: true, submit: true }));
    node.addEventListener("submit", event => {
        event.preventDefault();
        submit(Object.fromEntries(new FormData(node)));
    });
    return node;
}

function table(headers, rows, empty = "No records yet.") {
    if (!rows.length) return createElement("p", empty, "text-sm text-neutral-500");
    const wrap = createElement("div", null, "overflow-x-auto rounded-lg border border-neutral-200 dark:border-white/10");
    const node = createElement("table", null, "w-full text-left text-sm");
    const head = node.createTHead().insertRow();
    for (const title of headers) {
        const cell = createElement("th", title, "whitespace-nowrap px-3 py-2");
        cell.scope = "col";
        head.append(cell);
    }
    const body = node.createTBody();
    for (const row of rows) {
        const record = body.insertRow();
        record.className = "border-t border-neutral-200 dark:border-white/10";
        for (const value of row) {
            const cell = record.insertCell();
            cell.className = "px-3 py-2";
            if (value instanceof Node) cell.append(value);
            else cell.textContent = value ?? "—";
        }
    }
    wrap.append(node);
    return wrap;
}

function values(entries) {
    const list = createElement("dl", null, "grid gap-3 sm:grid-cols-2 lg:grid-cols-3");
    for (const [title, value] of entries) {
        const item = createElement("div", null, "min-w-0 rounded-lg border border-neutral-200 p-3 dark:border-white/10");
        item.append(createElement("dt", title, "text-sm text-neutral-500"), createElement("dd", value ?? "—", "break-all font-semibold"));
        list.append(item);
    }
    return list;
}

function safeURL(value) {
    try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
    } catch {
        return "";
    }
}

function install(root) {
    const select = key => root.querySelector(`[data-resource-${key}]`);
    const nav = select("nav");
    const navWrap = select("nav-wrap");
    const toolbar = select("actions");
    const deployButton = select("deploy");
    const breadcrumb = select("breadcrumb");
    const nativeSidebar = document.getElementById("main-nav-context-0");
    if (nativeSidebar) nativeSidebar.append(navWrap);
    const desktopActions = document.getElementById("resource-action-hud-slot");
    const desktopBreadcrumb = document.getElementById("server-topbar-context");
    const desktop = window.matchMedia("(min-width: 1280px)");
    const dock = () => {
        (desktop.matches && desktopActions ? desktopActions : select("action-anchor")).append(toolbar);
        (desktop.matches && desktopBreadcrumb ? desktopBreadcrumb : select("name").parentElement).append(breadcrumb);
    };
    dock();
    desktop.addEventListener("change", dock);
    document.addEventListener("livewire:navigating", () => {
        desktop.removeEventListener("change", dock);
        if (navWrap.parentElement !== select("nav-anchor")) navWrap.remove();
        if (toolbar.parentElement !== select("action-anchor")) toolbar.remove();
        if (breadcrumb.parentElement === desktopBreadcrumb) breadcrumb.remove();
    }, { once: true });

    const panel = select("panel");
    const status = select("status");
    const errors = select("error");
    const signIn = select("login");
    const query = new URLSearchParams(location.search);
    const workspaceId = query.get("workspace");
    const serviceId = query.get("service");
    const releaseId = recordId.test(query.get("deployment")) ? query.get("deployment") : null;
    const workspacePath = `/api/v1/workspaces/${workspaceId}`;
    const path = workspacePath + `/services/${serviceId}`;
    const href = (tab, params = {}) => urlFor("/onboarding", {
        step: "openstead-service", workspace: workspaceId, service: serviceId, tab, ...params,
    });
    let service;
    let role;
    let writable = false;
    let workerOnline = false;
    let running = false;
    let deployKey;
    let actionKey;
    const read = suffix => request(path + suffix);
    const title = (text) => createElement("h3", text, "text-sm font-semibold");
    const note = (text) => createElement("p", text, "text-sm text-neutral-500 dark:text-fg-dim");

    async function run(action) {
        if (running) return;
        running = true;
        errors.hidden = true;
        root.setAttribute("aria-busy", "true");
        panel.inert = signIn.inert = deployButton.disabled = true;
        try {
            await action();
        } catch (error) {
            errors.textContent = error.message;
            errors.hidden = false;
        } finally {
            root.removeAttribute("aria-busy");
            panel.inert = signIn.inert = running = false;
            deployButton.disabled = !workerOnline || !writable || !!service?.archived;
        }
    }

    function save(method, suffix, data, message, refresh) {
        void run(async () => {
            await mutate(method, path + suffix, data);
            await refresh();
            status.textContent = message;
        });
    }

    function settingsCard(name, id, ...contents) {
        const card = select("settings-card").content.firstElementChild.cloneNode(true);
        card.id = id;
        card.classList.add("scroll-mt-20");
        card.querySelector("h3").textContent = name;
        card.querySelector(".application-settings-section-body").append(...contents);
        return card;
    }

    function setupLifecycle() {
        const menu = toolbar.querySelector("[data-resource-menu]");
        const lifecycle = toolbar.querySelector("[data-resource-lifecycle]");
        menu.hidden = !workerOnline || !writable || !service.liveDeploymentId || service.archived;
        if (menu.hidden) return;
        const actions = service.lifecycleStatus === "suspended"
            ? [["resume", "Resume"]] : [["restart", "Restart"], ["suspend", "Stop"]];
        lifecycle.replaceChildren(...actions.map(([action, label]) => {
            const control = button(label, () => void run(async () => {
                if (action === "suspend" && !confirm(`Stop ${service.name}?`)) return;
                if (actionKey?.action !== action) actionKey = { action, id: crypto.randomUUID() };
                const { operation } = await post(path + "/actions", { action }, actionKey.id);
                location.assign(href("general", { operation: operation.id }));
            }));
            control.className = "listbox-option";
            return control;
        }));
    }

    async function general() {
        const config = service.configuration;
        const isDatabase = databases.has(service.kind);
        const destination = [note("Openstead Managed"), values([
            ["Region", service.deployedRegion ?? config.region], ["Health", service.healthStatus ?? service.status],
        ])];
        const appURL = safeURL(service.url);
        if (appURL && website.has(service.kind)) destination.push(link(new URL(appURL).host, appURL));
        if (service.runtimeDetail) destination.push(note(service.runtimeDetail));
        const name = writable ? field("name", "Name", { value: service.name, required: true })
            : values([["Name", service.name]]);
        const details = settingsCard(isDatabase ? "Database details" : "Application details", "resource-details-section", name);
        const access = settingsCard("Access", "resource-access-section", ...destination);
        panel.replaceChildren(details, access);
        if (!workerOnline) panel.append(note("Deployment workers are unavailable in this environment."));
        const operationId = query.get("operation");
        if (recordId.test(operationId)) {
            const { operation } = await read("/operations/" + operationId);
            panel.append(settingsCard("Service action", "resource-operation-section",
                values([["Action", operation.kind], ["Status", operation.status]]),
                button("Refresh status", () => void run(general))));
        }
        if (!writable) return;
        const buildFields = [];
        const runtimeFields = [];
        if (config.sourceType === "repository" && config.repository) {
            buildFields.push(field("repository", "Git Repository", { value: config.repository }),
                field("branch", "Branch", { value: config.branch }),
                field("rootDirectory", "Base Directory", { value: config.rootDirectory }),
                field("buildCommand", "Build Command", { value: config.buildCommand }),
                field("startCommand", "Start Command", { value: config.startCommand }));
        }
        if (config.sourceType === "image") runtimeFields.push(field("image", "Docker Image", { value: config.image }));
        if (service.kind === "static") buildFields.push(field("publishDirectory", "Publish Directory", { value: config.publishDirectory }));
        if (["web", "private"].includes(service.kind)) runtimeFields.push(field("port", "Ports Exposes", { value: config.port, type: "number" }));
        if (service.kind === "cron") runtimeFields.push(field("schedule", "Schedule", { value: config.schedule }));
        const settings = [details, access];
        if (buildFields.length) {
            const fields = createElement("div", null, "grid gap-3 md:grid-cols-2");
            fields.append(...buildFields);
            settings.push(settingsCard("Build & deploy", "resource-build-section", fields));
        }
        if (runtimeFields.length) settings.push(settingsCard("Container", "resource-container-section", ...runtimeFields));
        const editor = form(settings, "Save", ({ name, ...changes }) => {
            if ("port" in changes) changes.port = Number(changes.port);
            save("PATCH", "", { name: name.trim(), configuration: changes }, "Settings saved.", async () => {
                ({ service } = await read(""));
                updateHeading();
                await general();
            });
        });
        editor.className = "application-settings-form flex flex-col gap-6";
        const saveButton = editor.querySelector("button[type=submit]");
        details.querySelector("header").append(saveButton);
        panel.prepend(editor);
    }

    async function environment() {
        const { variables } = await read("/variables");
        let visibleSecret;
        const clearSecret = () => {
            if (visibleSecret) visibleSecret.textContent = "Reveal";
            visibleSecret = null;
            edit.replaceChildren();
        };
        const rows = variables.map(variable => {
            const actions = createElement("div", null, "flex gap-2");
            if (writable) {
                const reveal = button("Reveal", () => void run(async () => {
                    const hide = visibleSecret === reveal;
                    clearSecret();
                    if (hide) return;
                    const { value } = await post(path + "/variables/" + variable.id + "/reveal", {});
                    edit.append(title(variable.key), createElement("pre", value,
                        "overflow-auto whitespace-pre-wrap break-all rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/10"));
                    reveal.textContent = "Hide";
                    visibleSecret = reveal;
                }));
                actions.append(reveal, button("Edit", () => {
                    clearSecret();
                    edit.append(form([
                        field("key", "Key", { value: variable.key, required: true }),
                        field("value", "New value", { type: "password" }),
                    ], "Save variable", data => {
                        if (!data.value) delete data.value;
                        save("PATCH", "/variables/" + variable.id, data, "Variable updated.", environment);
                    }));
                    edit.querySelector("input").focus();
                }), button("Delete", () => {
                    if (confirm(`Remove ${variable.key} from this service?`)) {
                        save("DELETE", "/variables/" + variable.id, {}, "Variable removed.", environment);
                    }
                }));
            }
            return [variable.key, variable.configured ? "Configured" : "Unset", actions];
        });
        const edit = createElement("div");
        window.addEventListener("pagehide", clearSecret, { once: true });
        panel.replaceChildren(table(["Key", "Value", "Actions"], rows, "No environment variables configured."), edit);
        if (writable) panel.append(title("Add variable"), form([
            field("key", "Key", { required: true }), field("value", "Value", { type: "password" }),
        ], "Add variable", data => save("POST", "/variables", data, "Variable added.", environment)));
        panel.append(note("Values stay hidden. Deploy again to apply environment changes."));
    }

    async function compute() {
        const { plans } = await read("/compute-options");
        const current = plans.find(plan => plan.id === service.configuration.plan);
        panel.replaceChildren(values([
            ["Current size", current?.name ?? service.configuration.plan],
            ["CPU", current ? `${current.cpu} vCPU` : null],
            ["Memory", current ? `${current.memoryMb} MiB` : null],
        ]), table(["Runtime size", "CPU", "Memory", "Capacity"], plans.map(plan => [
            plan.name + (plan.requiresPro ? " · Pro" : ""), `${plan.cpu} vCPU`, `${plan.memoryMb} MiB`,
            plan.capacityFits ? "Fits current capacity" : "Capacity review needed",
        ])));
        if (writable && plans.length) panel.append(form([
            field("plan", "Runtime size", { value: service.configuration.plan, options: plans
                .filter(plan => plan.selfServiceAvailable || plan.id === service.configuration.plan)
                .map(plan => [plan.id, plan.name + (plan.requiresPro ? " · Pro" : "")]) }),
        ], "Save runtime size", ({ plan }) => save("PATCH", "", { configuration: { plan } },
            "Runtime size saved. Deploy to apply it.", async () => {
                ({ service } = await read(""));
                await compute();
            })));
    }

    function period(name, label, selected, options, tab) {
        return form([field(name, label, { value: selected, options: options.map(value => [value, `${value} days`]) })],
            "Apply", data => location.assign(href(tab, data)));
    }

    async function usage() {
        const options = ["7", "30", "90"];
        const days = options.includes(query.get("days")) ? query.get("days") : "30";
        const data = await request(urlFor(workspacePath + "/usage", { days }));
        const row = data.services.find(item => item.id === serviceId);
        const metrics = row && values([
            ["CPU hours", number.format(row.cpuHours)], ["Memory GiB-hours", number.format(row.memoryGbHours)],
            ["Storage GiB-hours", number.format(row.storageGbHours)], ["Build minutes", number.format(row.buildMinutes)],
            ["Network received", bytes(row.networkRxBytes)], ["Network sent", bytes(row.networkTxBytes)],
        ]);
        const runtime = await read("/metrics?hours=24");
        panel.replaceChildren(period("days", "Usage period", days, options, "usage"),
            metrics || note("No usage recorded for this service in this period."),
            title("Runtime metrics · Last 24 hours"),
            table(["Time", "CPU", "Memory", "Replicas"], (runtime.items ?? []).slice(-24).reverse().map(item =>
                [date.format(new Date(item.timestamp)), `${number.format(item.cpuPercent)}%`, bytes(item.memoryBytes), item.replicas]),
            runtime.reason ?? "No runtime samples recorded."));
    }

    async function analytics() {
        const options = ["1", "7", "30"];
        const days = options.includes(query.get("days")) ? query.get("days") : "7";
        const data = await read(urlFor("/analytics", { days }));
        panel.replaceChildren(period("days", "Analytics period", days, options, "analytics"),
            note(data.enabled ? "Page view collection is enabled." : "Page view collection is disabled."),
            values([["Page views", data.summary.pageViews], ["Estimated visitors", data.summary.visitors], ["Online now", data.summary.onlineNow]]),
            title("Top pages"), table(["Path", "Page views"], data.paths.map(row => [row.path, row.pageViews])),
            title("Daily traffic"), table(["Day", "Page views", "Estimated visitors"], data.timeline.map(row => [row.day, row.pageViews, row.visitors])),
            title("Referrers"), table(["Host", "Page views"], data.referrers.map(row => [row.referrer_host, row.pageViews])));
        if (writable) panel.append(title("Collection settings"), form([
            field("enabled", "Collection", { value: data.enabled ? "on" : "off", options: [["on", "Enabled"], ["off", "Disabled"]] }),
            field("origins", "Allowed HTTPS origins, one per line", { type: "textarea", value: data.origins.join("\n") }),
            field("excludedPaths", "Excluded paths, one per line", { type: "textarea", value: data.excludedPaths.join("\n") }),
        ], "Save analytics settings", settings => save("PATCH", "/analytics", {
            enabled: settings.enabled === "on",
            origins: settings.origins.split("\n").map(value => value.trim()).filter(Boolean),
            excludedPaths: settings.excludedPaths.split("\n").map(value => value.trim()).filter(Boolean),
        }, "Analytics settings saved.", analytics)));
        if (writable && data.enabled && data.collectionToken) panel.append(title("Collection setup"), values([
            ["Script URL", data.scriptUrl], ["Collection token", data.collectionToken],
        ]));
    }

    async function deployments() {
        const cursor = query.get("cursor");
        const data = await read(cursor ? urlFor("/deploys", { cursor }) : "/deploys");
        const rows = data.items.map(item => [
            item.status, item.commitMessage || item.commitSha?.slice(0, 8), item.branch,
            date.format(new Date(item.createdAt)),
            link("View deployment", href("deployments", { deployment: item.id })),
        ]);
        if (releaseId) {
            panel.innerHTML = `
                <section class="space-y-3" hidden>
                    <h3 tabindex="-1" class="text-sm font-semibold">Deployment progress</h3>
                    <p data-deployment-state role="status">Loading deployment…</p>
                    <p data-deployment-detail class="text-sm"></p>
                    <pre data-deployment-logs aria-label="Deployment logs" tabindex="0" class="max-h-96 overflow-auto whitespace-pre-wrap break-all text-sm">No logs yet.</pre>
                    <p data-deployment-refresh-error role="status" class="text-sm text-error"></p>
                    <button data-deployment-retry type="button" class="button" hidden>Retry status</button>
                    <a data-deployment-open class="button" target="_blank" rel="noopener noreferrer" hidden>Open app</a>
                </section>`;
            const release = panel.firstElementChild;
            watchDeployment(release, { workspaceId, serviceId, deploymentId: releaseId, request });
            panel.append(link("Build logs for this deployment", href("build-logs", { deployment: releaseId })));
        } else {
            panel.replaceChildren();
        }
        panel.append(table(["Status", "Commit", "Branch", "Created", "Logs"], rows, "No deployments yet."));
        if (data.page?.nextCursor) panel.append(link("Older deployments", href("deployments", { cursor: data.page.nextCursor })));
        if (cursor) panel.append(link("Latest deployments", href("deployments")));
    }

    async function logs(tab) {
        const source = tab === "build-logs" ? "build" : "runtime";
        const search = query.get("search")?.slice(0, 200) ?? "";
        const hours = ["1", "24", "168", "720"].includes(query.get("hours")) ? query.get("hours") : releaseId ? "720" : "24";
        const params = new URLSearchParams({ source, hours, limit: "200" });
        if (search) params.set("search", search);
        if (releaseId) params.set("deployment", releaseId);
        const controls = form([
            field("search", "Search log messages", { value: search }),
            field("hours", "Log period", { value: hours, options: [["1", "Last hour"], ["24", "Last 24 hours"], ["168", "Last 7 days"], ["720", "Last 30 days"]] }),
        ], "Apply filters", data => location.assign(href(tab, { ...data, ...(releaseId && { deployment: releaseId }) })));
        const output = createElement("pre", "Loading logs…", "max-h-[32rem] overflow-auto whitespace-pre-wrap break-all rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/10");
        output.tabIndex = 0;
        output.setAttribute("aria-label", tab === "build-logs" ? "Build logs" : "Runtime logs");
        panel.replaceChildren(controls);
        if (releaseId) panel.append(link("Show logs from all deployments", href(tab)));
        panel.append(button("Refresh logs", () => void run(async () => refresh())), output);
        let cursor;
        let lines = [];
        async function refresh() {
            if (cursor != null) params.set("after", cursor);
            const data = await read("/logs?" + params);
            if (data.items.length) {
                lines = [...lines, ...data.items.map(item => `${item.timestamp} [${item.level}] ${item.message}`)].slice(-400);
            }
            cursor = data.cursor || cursor;
            output.textContent = lines.join("\n") || data.reason || "No matching log lines.";
        }
        await refresh();
    }

    async function domains() {
        const data = await read("/domains");
        panel.replaceChildren();
        if (!data.items.length) panel.append(note("No custom domains."));
        for (const item of data.items) {
            const wrapper = createElement("section", null, "space-y-2");
            wrapper.append(title(item.name), values([["DNS status", item.status], ["Certificate", item.certificateStatus]]),
                table(["Type", "Name", "Value"], item.records.map(record => [record.type, record.name, record.value])));
            if (item.detail) wrapper.append(note(item.detail));
            if (writable && workerOnline) wrapper.append(button("Verify DNS", () =>
                save("POST", "/domains/" + item.id + "/verify", {}, "Verification queued.", domains)));
            panel.append(wrapper);
        }
        if (writable) panel.append(form([field("name", "Domain", { required: true })], "Add domain",
            data => save("POST", "/domains", data, "Domain added.", domains)));
    }

    async function backups() {
        const data = await read("/backups");
        panel.replaceChildren(table(["Backup", "Status", "Created"], (data.items ?? []).map(item =>
            [item.name ?? item.id, item.status, item.createdAt ? date.format(new Date(item.createdAt)) : null]),
        data.reason ?? "No database backups yet."));
        if (writable && workerOnline && data.available && ["admin", "owner"].includes(role)) {
            panel.append(button("Create backup", () => save("POST", "/backups", {}, "Backup queued.", backups), { primary: true }));
        }
    }

    async function connections() {
        const data = await read("/connections");
        panel.replaceChildren(note(data.detail || (data.available ? "Database connections are available." : "No database connection is available.")),
            values([["Internal host", data.internalHost]]));
        if (writable && data.credentialsAvailable) {
            const reveal = button("Reveal connection details", () => void run(async () => {
                const { credentials } = await post(path + "/connections/reveal", {});
                const keys = [["Connection URL", credentials.url], ["Host", credentials.host], ["Port", credentials.port],
                    ["Database", credentials.database], ["Username", credentials.user], ["Password", credentials.password]];
                const details = values(keys.filter(([, value]) => value));
                if (!details.children.length) {
                    details.append(note("The backend did not return connection credentials."));
                }
                reveal.replaceWith(details, button("Hide connection details", () => void run(connections)));
            }));
            panel.append(reveal);
        }
    }

    async function runs() {
        const data = await read("/runs");
        panel.replaceChildren(table(["Run", "Status", "Started", "Output"], (data.items ?? []).map(item => [
            item.kind, item.status, item.startedAt ? date.format(new Date(item.startedAt)) : null,
            createElement("pre", item.output || "—", "max-h-40 max-w-xl overflow-auto whitespace-pre-wrap break-all"),
        ]), data.reason ?? "No runs yet."));
    }

    function updateHeading() {
        select("name").textContent = service.name;
        breadcrumb.querySelector("[data-resource-crumb-name]").textContent = service.name;
        const state = (service.displayStatus || service.status).replaceAll("_", " ");
        const statuses = { ready: "Running", live: "Running", suspended: "Stopped", failed: "Failed", draft: "Not deployed" };
        breadcrumb.querySelector("[data-resource-context]").textContent = statuses[state] || state[0].toUpperCase() + state.slice(1);
        document.title = service.name + " | Openstead";
        const color = ["ready", "live"].includes(state) ? "bg-emerald-500"
            : ["failed", "unavailable"].includes(state) ? "bg-red-500" : "bg-neutral-400";
        breadcrumb.querySelector("[data-resource-dot]").className = "size-1.5 rounded-full " + color;
    }

    function renderNavigation(tabs, active) {
        const groups = [
            ["Settings", ["general", "domains", "environment", "connections"]],
            ["Observe & troubleshoot", ["logs", "deployments", "build-logs", "usage", "analytics"]],
            ["Automation", ["runs", "backups"]],
            ["Operations", ["compute"]],
        ];
        nav.replaceChildren();
        for (const [name, entries] of groups) {
            const keys = entries.filter(key => tabs.has(key));
            if (!keys.length) continue;
            const group = createElement("div", null, "grid gap-0.5 border-t border-neutral-200 py-2 first:border-t-0 dark:border-white/[0.06]");
            group.setAttribute("role", "group");
            group.setAttribute("aria-label", name);
            for (const key of keys) {
                const item = createElement("a", null, "menu-item" + (key === active ? " menu-item-active" : ""));
                item.href = href(key);
                const icon = root.querySelector(`[data-resource-icon="${key}"]`);
                if (icon) item.append(icon.content.cloneNode(true));
                item.append(createElement("span", tabs.get(key)[0], "menu-item-label"));
                if (key === active) item.setAttribute("aria-current", "page");
                group.append(item);
            }
            nav.append(group);
        }
        navWrap.hidden = false;
    }

    async function load() {
        if (!recordId.test(workspaceId) || !recordId.test(serviceId)) {
            status.textContent = "Choose a service from Projects.";
            return;
        }
        status.textContent = "Loading service…";
        try {
            const [overview, details, { capabilities }] = await Promise.all([
                request(urlFor("/api/v1/console", { mode: "overview", strict: "1", workspace: workspaceId })),
                read(""), request("/api/v1/catalog"),
            ]);
            service = details.service;
            if (overview.accessError || overview.selected !== workspaceId) throw new Error(overview.accessError || "Service unavailable.");
            role = overview.workspace.role;
            const project = overview.projects.find(item => item.id === service.projectId);
            const env = project?.environments.find(item => item.id === service.environmentId);
            writable = role !== "viewer" && (!env?.protected || ["admin", "owner"].includes(role));
            workerOnline = capabilities.deployments && capabilities.workerOnline;
            signIn.hidden = true;
            const projectQuery = { workspace: workspaceId, ...(project && { project: project.id }) };
            const projectBreadcrumb = breadcrumb.querySelector("[data-resource-project]");
            projectBreadcrumb.href = urlFor("/projects", projectQuery);
            projectBreadcrumb.textContent = project?.name ?? "Projects";
            breadcrumb.querySelector("[data-resource-environment]").textContent = env?.name ?? "Unassigned";
            breadcrumb.hidden = false;
            updateHeading();
            const appURL = safeURL(service.url);
            if (appURL && website.has(service.kind)) {
                toolbar.querySelector("[data-resource-url]").href = appURL;
                toolbar.querySelector("[data-resource-links]").hidden = false;
            }
            toolbar.querySelector("[data-resource-deploy-actions]").hidden = !writable || service.archived;
            deployButton.title = workerOnline ? "" : "Deployment workers are unavailable in this environment.";
            toolbar.querySelector("[data-resource-deploy-label]").textContent = service.deploymentId ? "Redeploy" : "Deploy";
            setupLifecycle();
            const tabs = new Map([
                ["general", ["General", general]], ["environment", ["Environment Variables", environment]],
                ["compute", ["Compute", compute]], ["usage", ["Usage", usage]],
                ["deployments", ["Deployments", deployments]],
                ["logs", ["Runtime Logs", () => logs("logs")]], ["build-logs", ["Build Logs", () => logs("build-logs")]],
            ]);
            if (website.has(service.kind)) {
                tabs.set("analytics", ["Analytics", analytics]);
                tabs.set("domains", ["Domains", domains]);
            }
            if (databases.has(service.kind)) {
                tabs.set("backups", ["Backups", backups]);
                if (role !== "viewer") tabs.set("connections", ["Connections", connections]);
            }
            if (["web", "private", "worker", "cron", "workflow"].includes(service.kind)) tabs.set("runs", ["Runs", runs]);
            const requested = query.get("tab");
            const active = tabs.has(requested) ? requested : releaseId ? "deployments" : "general";
            renderNavigation(tabs, active);
            select("layout").hidden = false;
            status.textContent = "";
            const [label, render] = tabs.get(active);
            const panelTitle = select("panel-title");
            panelTitle.textContent = label;
            if (active === "general") {
                select("panel-shell").classList.remove("application-settings-section");
                panelTitle.parentElement.classList.add("sr-only");
                panel.classList.remove("application-settings-section-body");
            }
            await render();
            if (active === "general") {
                const children = createElement("div", null, "nav-children flex flex-col gap-0.5 py-1");
                for (const card of panel.querySelectorAll("section[id]")) {
                    const text = card.querySelector("h3").textContent;
                    const anchor = createElement("a", null, "menu-subitem");
                    anchor.href = "#" + card.id;
                    anchor.append(createElement("span", text, "menu-item-label"));
                    children.append(anchor);
                }
                nav.querySelector('[aria-current="page"]').after(children);
            }
        } catch (error) {
            status.textContent = error.status === 401 ? "Sign in to continue." : "";
            if (error.status === 401) signIn.hidden = false;
            else throw error;
        }
    }

    signIn.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(signIn));
        signIn.elements.password.value = "";
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", data);
            await load();
        });
    });
    deployButton.addEventListener("click", () => void run(async () => {
        if (!workerOnline || !writable || service.archived) return;
        deployKey ??= crypto.randomUUID();
        const { deployment } = await post(path + "/deploys", {}, deployKey);
        location.assign(href("deployments", { deployment: deployment.id }));
    }));
    void run(load);
}

const installed = new WeakSet();
function installService() {
    const root = document.querySelector("[data-openstead-service]");
    if (root && !installed.has(root)) {
        installed.add(root);
        install(root);
    }
}
installService();
document.addEventListener("livewire:navigated", installService);
