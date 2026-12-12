import { diagnosisEvidence, repairReview } from "./openstead-repair.js";
import { mutate, post, recordId, request } from "./openstead-api.js";
import { notify, button, createElement, field, form, link, safeURL, servicePageURL, table, urlFor, values } from "./openstead-ui.js?v=routes-1";
import { watchDeployment } from "./openstead-deployment-progress.js?v=observability-1";
import { logConsole } from "./openstead-log-console.js?v=observability-1";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const bytes = value => `${number.format(value / 1024 ** 2)} MiB`;
const databases = new Set(["postgres", "mysql", "redis"]);
const databaseLabels = { postgres: "PostgreSQL", mysql: "MySQL", redis: "Redis" };
const website = new Set(["web", "static"]);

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
    const placeholder = select("loading");
    const signIn = select("login");
    const domainDialog = select("domain-dialog");
    domainDialog.addEventListener("cancel", event => {
        if (domainDialog.getAttribute("aria-busy") === "true") event.preventDefault();
    });
    domainDialog.addEventListener("close", () => {
        if (document.activeElement === document.body) panel.querySelector("[data-domain-refresh]")?.focus();
    });
    const query = new URLSearchParams(location.search);
    let workspaceId = query.get("workspace");
    const serviceId = location.pathname.match(/^\/services\/([^/]+)$/)?.[1] || query.get("service");
    const releaseId = recordId.test(query.get("deployment")) ? query.get("deployment") : null;
    let workspacePath;
    let path;
    const href = (tab, params = {}) => servicePageURL(serviceId, { tab, ...params });
    let service;
    let role;
    let writable = false;
    let workerOnline = false;
    let capabilities = {};
    let regions = [];
    let running = false;
    let deployKey;
    let actionKey;
    const read = suffix => request(path + suffix);
    const title = (text) => createElement("h3", text, "text-sm font-semibold");
    const note = (text) => createElement("p", text, "text-sm text-neutral-500 dark:text-fg-dim");

    async function run(action) {
        if (running) return;
        running = true;
        root.setAttribute("aria-busy", "true");
        panel.inert = signIn.inert = deployButton.disabled = true;
        try {
            await action();
        } catch (error) {
            notify(error.message, "danger");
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
            notify(message);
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
            const control = button(label, () => {
                menu.open = false;
                menu.querySelector("summary").focus();
                void run(async () => {
                    if (action === "suspend" && !confirm(`Stop ${service.name}?`)) return;
                    if (actionKey?.action !== action) actionKey = { action, id: crypto.randomUUID() };
                    const { operation } = await post(path + "/actions", { action }, actionKey.id);
                    location.assign(href("general", { operation: operation.id }));
                });
            });
            control.className = "listbox-option";
            return control;
        }));
    }

    async function general() {
        const config = service.configuration;
        const isDatabase = databases.has(service.kind);
        const region = service.deployedRegion || config.region;
        const regionLabel = regions.find(item => item.id === region)?.name || region;
        const observed = service.healthStatus || service.displayStatus || service.status || "Unknown";
        const health = observed === "ready" ? "Healthy" : observed.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase());
        const destination = [values([
            ["Region", regionLabel], ["Health", health],
        ])];
        const appURL = safeURL(service.url);
        if (appURL && website.has(service.kind)) destination.push(link(new URL(appURL).host, appURL));
        if (website.has(service.kind)) destination.push(link("Manage domains", href("domains")));
        if (service.runtimeDetail) destination.push(note(service.runtimeDetail));
        const name = writable ? field("name", "Name", { value: service.name, required: true })
            : values([["Name", service.name]]);
        const databaseDetails = isDatabase ? values([
            ["Engine", databaseLabels[service.kind]],
            ...(service.internalPort ? [["Port", service.internalPort]] : []),
        ]) : null;
        const details = settingsCard(isDatabase ? "Database details" : "Application details", "resource-details-section",
            ...(databaseDetails ? [name, databaseDetails] : [name]));
        const access = settingsCard("Access", "resource-access-section", ...destination);
        panel.replaceChildren(details, access);
        if (isDatabase && role !== "viewer") {
            try {
                access.querySelector(".application-settings-section-body").append(await connectionDetails());
            } catch (error) {
                access.querySelector(".application-settings-section-body").append(note(error.message), link("Open Connections", href("connections")));
            }
        }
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
        if (["web", "private"].includes(service.kind)) runtimeFields.push(field("port", "Port", { value: config.port, type: "number" }));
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

    async function environment({ files = false } = {}) {
        const section = files ? "/secret-files" : "/variables";
        const noun = files ? "Secret file" : "Variable";
        const { variables } = await read(section);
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
                    const { value } = await post(path + section + "/" + variable.id + "/reveal", {});
                    edit.append(title(variable.key), createElement("pre", value,
                        "overflow-auto whitespace-pre-wrap break-all rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/10"));
                    reveal.textContent = "Hide";
                    visibleSecret = reveal;
                }));
                actions.append(reveal, button("Edit", () => {
                    clearSecret();
                    edit.append(form([
                        field("key", files ? "Path" : "Key", { value: variable.key, required: true }),
                        field("value", "New value", { type: files ? "textarea" : "password" }),
                    ], "Save variable", data => {
                        if (!data.value) delete data.value;
                        save("PATCH", section + "/" + variable.id, data, noun + " updated.", () => environment({ files }));
                    }));
                    edit.querySelector("input").focus();
                }), button("Delete", () => {
                    if (confirm(`Remove ${variable.key} from this service?`)) {
                        save("DELETE", section + "/" + variable.id, {}, noun + " removed.", () => environment({ files }));
                    }
                }));
            }
            return [variable.key, variable.configured ? "Configured" : "Unset", actions];
        });
        const edit = createElement("div");
        window.addEventListener("pagehide", clearSecret, { once: true });
        panel.replaceChildren(table([files ? "Path" : "Key", "Value", "Actions"], rows, files ? "No secret files configured." : "No environment variables configured."), edit);
        if (writable) panel.append(title(files ? "Add secret file" : "Add variable"), form([
            field("key", files ? "Path" : "Key", { required: true }),
            field("value", "Value", { type: files ? "textarea" : "password" }),
        ], files ? "Add secret file" : "Add variable",
        data => save("POST", section, data, noun + " added.", () => environment({ files }))));
        panel.append(note("Values stay hidden until revealed. Deploy again to apply changes."));
        if (!files) panel.append(link("Manage shared variables",
            urlFor("/onboarding", { step: "openstead-workspace", tab: "env-groups", workspace: workspaceId })));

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

    function deploymentDiagnosis() {
        const status = note("");
        status.setAttribute("role", "status");
        const output = createElement("div", null, "space-y-3");
        output.hidden = true;
        const trigger = button("Diagnose failure", async () => {
            trigger.disabled = true;
            status.textContent = "Checking deployment evidence…";
            try {
                const { diagnosis } = await read(`/deploys/${releaseId}/diagnosis`);
                output.replaceChildren(...diagnosisEvidence(diagnosis));
                output.hidden = false;
                status.textContent = "Diagnosis ready.";
                trigger.textContent = "Refresh diagnosis";
            } catch (error) {
                status.textContent = error.message || "Could not load the diagnosis. Try again.";
            } finally {
                trigger.disabled = false;
            }
        });
        const card = settingsCard("Deployment diagnosis", "deployment-diagnosis", link("Ask Agent", urlFor("/agent", { workspace: workspaceId, service: serviceId, deployment: releaseId })),
            trigger, status, output);
        if (writable && !service.archived && service.kind === "web") {
            card.querySelector(".application-settings-section-body").append(repairReview({ workspace: workspaceId, service: serviceId, deployment: releaseId }));
        }
        card.hidden = true;
        return card;
    }

    async function deployments() {
        if (releaseId) {
            panel.innerHTML = `
                <section class="space-y-4" hidden>
                    <div class="openstead-release-summary">
                        <div class="openstead-release-heading">
                            <h3 tabindex="-1">Release details</h3>
                            <p data-deployment-state role="status" class="openstead-release-state">Loading…</p>
                        </div>
                        <dl data-deployment-metadata class="openstead-release-metadata"></dl>
                        <ol data-deployment-steps aria-label="Deployment stages" class="openstead-release-stages" hidden></ol>
                        <p data-deployment-detail class="openstead-release-detail"></p>
                    </div>
                    <details class="openstead-release-output" open>
                        <summary>Logs from this deployment</summary>
                        <div data-deployment-logs></div>
                    </details>
                    <p data-deployment-refresh-error role="status" class="text-sm text-error"></p>
                    <button data-deployment-retry type="button" class="button" hidden>Retry status</button>
                </section>`;
            const release = panel.firstElementChild;
            const actions = createElement("nav", null, "flex flex-wrap items-center gap-2");
            actions.setAttribute("aria-label", "Deployment actions");
            actions.append(link("All deployments", href("deployments")),
                link("Runtime logs", href("logs", { deployment: releaseId })));
            const app = link("Open app", "#");
            app.dataset.deploymentOpen = "";
            app.target = "_blank";
            app.rel = "noopener noreferrer";
            app.hidden = true;
            actions.append(app);
            release.prepend(actions);
            const diagnosis = deploymentDiagnosis();
            release.append(diagnosis);
            watchDeployment(release, { workspaceId, serviceId, deploymentId: releaseId, request,
                onStatus: status => { diagnosis.hidden = status !== "failed"; } });
            if (!databases.has(service.kind) && service.configuration.sourceType !== "image")
                actions.append(link("Build logs", href("build-logs", { deployment: releaseId })));
            if (writable && workerOnline) {
                const { deployment } = await read("/deploys/" + releaseId);
                if (!["failed", "live", "superseded", "cancelled"].includes(deployment.status) && !deployment.cancelRequested) {
                    actions.append(button("Cancel deployment", () => {
                        if (confirm("Cancel this deployment?")) save("POST", "/deploys/" + releaseId + "/cancel", {},
                            "Cancellation requested.", () => location.reload());
                    }));
                }
                if (deployment.canRollback && service.liveDeploymentId !== releaseId) {
                    actions.append(button("Rollback to this release", () => void run(async () => {
                        if (prompt("Type the service name to deploy this release again.") !== service.name) return;
                        const { deployment } = await post(path + "/deploys/" + releaseId + "/rollback",
                            { confirm: service.name, requestId: crypto.randomUUID() });
                        location.assign(href("deployments", { deployment: deployment.id }));
                    })));
                }
            }
            return;
        }
        panel.replaceChildren();
        const cursor = query.get("cursor");
        const data = await read(cursor ? urlFor("/deploys", { cursor }) : "/deploys");
        const rows = data.items.map(item => {
            const status = createElement("span", item.status === "live" ? "Live" : item.status, "openstead-release-state");
            status.dataset.state = item.status;
            return [
                status, item.commitMessage || item.commitSha?.slice(0, 8), item.branch,
                date.format(new Date(item.createdAt)),
                link("View deployment", href("deployments", { deployment: item.id })),
            ];
        });
        panel.append(table(["Status", "Commit", "Branch", "Created", "Logs"], rows, "No deployments yet."));
        if (data.page?.nextCursor) panel.append(link("Older deployments", href("deployments", { cursor: data.page.nextCursor })));
        if (cursor) panel.append(link("Latest deployments", href("deployments")));
    }

    async function logs(tab) {
        const source = tab === "build-logs" ? "build" : "runtime";
        const search = query.get("search")?.slice(0, 200) ?? "";
        const hours = ["1", "24", "168", "720"].includes(query.get("hours")) ? query.get("hours") : releaseId ? "720" : "24";
        const level = ["info", "warning", "error"].includes(query.get("level")) ? query.get("level") : "";
        const params = new URLSearchParams({ source, hours, limit: "200" });
        if (search) params.set("search", search);
        if (level) params.set("level", level);
        if (releaseId) params.set("deployment", releaseId);
        const controls = createElement("form", null, "openstead-log-filters");
        const term = createElement("input", null, "input");
        term.type = "search";
        term.name = "search";
        term.value = search;
        term.maxLength = 200;
        term.placeholder = "Search log messages";
        term.setAttribute("aria-label", "Search log messages");
        const period = field("hours", "Time range", { value: hours, options: [
            ["1", "Last hour"], ["24", "Last 24 hours"], ["168", "Last 7 days"], ["720", "Last 30 days"],
        ] }).querySelector("select");
        period.setAttribute("aria-label", "Time range");
        const severity = field("level", "Log level", { value: level, options: [
            ["", "All levels"], ["info", "Info"], ["warning", "Warning"], ["error", "Error"],
        ] }).querySelector("select");
        severity.setAttribute("aria-label", "Log level");
        controls.append(term, period, severity, button("Apply", null, { submit: true }));
        controls.addEventListener("submit", event => {
            event.preventDefault();
            location.assign(href(tab, { ...Object.fromEntries(new FormData(controls)), deployment: releaseId }));
        });
        period.addEventListener("change", () => controls.requestSubmit());
        severity.addEventListener("change", () => controls.requestSubmit());
        let live = source === "runtime" && !releaseId;
        const output = logConsole(tab === "build-logs" ? "Build logs" : "Runtime logs", {
            follow: live,
            inspect: source === "runtime",
            filters: controls,
            releaseLink: deployment => href("deployments", { deployment }),
            refresh: () => void refresh(),
            ...(source === "runtime" && { liveChanged(active) {
                live = active;
                clearTimeout(refreshTimer);
                if (active) void refresh();
            } }),
            older: () => void refresh(true),
        });
        panel.replaceChildren();
        if (releaseId) {
            const scope = createElement("nav", null, "flex flex-wrap gap-2");
            scope.setAttribute("aria-label", "Log scope");
            scope.append(link("Deployment details", href("deployments", { deployment: releaseId })), link("All deployments’ logs", href(tab)));
            panel.append(scope);
        }
        const logStatus = note("");
        logStatus.setAttribute("role", "status");
        panel.append(output.element, logStatus);
        let cursor;
        let olderCursor;
        let lines = [];
        let refreshing = false;
        let refreshTimer;
        async function refresh(prepend = false) {
            if (refreshing || !output.element.isConnected) return;
            refreshing = true;
            clearTimeout(refreshTimer);
            let delay = 10000;
            try {
                const requestParams = new URLSearchParams(params);
                if (prepend && olderCursor) requestParams.set("before", olderCursor);
                else if (cursor != null) requestParams.set("after", cursor);
                const data = await read("/logs?" + requestParams);
                if (prepend || cursor == null) olderCursor = data.olderCursor;
                if (!prepend) cursor = data.cursor ?? cursor;
                if (data.items.length || !lines.length) {
                    lines = prepend ? [...data.items, ...lines] : [...lines, ...data.items];
                    if (lines.length > 2000) {
                        lines = prepend ? lines.slice(0, 2000) : lines.slice(-2000);
                        if (prepend) cursor = lines.at(-1).id;
                        else olderCursor = lines[0].id;
                    }
                    output.update(lines, { empty: data.reason || "No matching log lines.", hasOlder: !!olderCursor, prepend });
                }
                logStatus.textContent = "";
                if (data.hasMore) delay = 250;
            } catch (error) {
                logStatus.textContent = error.message;
                if ([401, 403, 404].includes(error.status)) delay = 0;
            } finally {
                refreshing = false;
                if (delay && live && output.element.isConnected) refreshTimer = setTimeout(refresh, delay);
            }
        }
        await refresh();
        if (tab === "build-logs" && releaseId) {
            const { deployment } = await read("/deploys/" + releaseId);
            if (deployment.status === "failed") {
                const diagnosis = deploymentDiagnosis();
                diagnosis.hidden = false;
                panel.insertBefore(diagnosis, output.element);
            }
        }
    }

    async function domains() {
        let data = await read("/domains");
        const canEdit = writable && !service.archived;
        const dialog = domainDialog;
        const close = dialog.querySelector('form[method="dialog"] button');
        const dialogTitle = select("domain-title");
        const content = select("domain-content");
        const dateLabel = value => value ? date.format(new Date(value)) : "—";
        const active = item => item.status === "verified" && item.certificateStatus === "issued";
        const providerLookups = new Map();

        function badge(item) {
            const [label, color] = active(item) ? ["Active", "bg-emerald-500"] : {
                deleting: ["Removing", "bg-warning"],
                error: ["Needs attention", "bg-red-500"],
                verified: ["Provisioning HTTPS", "bg-warning"],
                verifying: [workerOnline ? "Checking DNS" : "Awaiting worker", "bg-warning"],
            }[item.status] ?? ["Setup required", "bg-warning"];
            const node = select("domain-badge").content.firstElementChild.cloneNode(true);
            node.firstElementChild.classList.add(color);
            node.lastElementChild.textContent = label;
            return node;
        }

        async function dialogAction(action) {
            if (content.inert) return;
            content.inert = close.disabled = true;
            dialog.setAttribute("aria-busy", "true");
            try {
                await action();
            } catch (error) {
                notify(error.message, "danger");
            } finally {
                content.inert = close.disabled = false;
                dialog.removeAttribute("aria-busy");
            }
        }

        function openDialog(label, ...body) {
            dialogTitle.textContent = label;
            content.replaceChildren(...body);
            if (!dialog.open) dialog.showModal();
            (content.querySelector("input") ?? dialogTitle).focus();
        }

        function copyRecord(record, key) {
            const label = key === "name" ? "Name" : "Value";
            const row = createElement("dd", null, "flex min-w-0 flex-wrap items-center justify-between gap-2");
            const value = createElement("code", record[key], "select-all wrap-anywhere text-xs");
            const copy = button("Copy", async () => {
                try {
                    await navigator.clipboard.writeText(record[key]);
                    notify(`${record.type} ${key} copied.`);
                } catch {
                    notify("Clipboard is unavailable. Select the record text to copy it.", "danger");
                }
            });
            copy.setAttribute("aria-label", `Copy ${record.type} ${label.toLowerCase()}`);
            row.append(value, copy);
            const entry = createElement("div", null, "min-w-0");
            entry.append(createElement("dt", label, "text-xs text-neutral-500 dark:text-fg-dim"), row);
            return entry;
        }

        function recordCard(record, label) {
            const section = createElement("section", null, "min-w-0 space-y-2 rounded-lg border border-neutral-200 p-3 dark:border-white/10");
            const fields = createElement("dl", null, "grid gap-2");
            fields.append(copyRecord(record, "name"), copyRecord(record, "value"));
            section.append(title(`${record.type} · ${label}`), fields);
            return section;
        }

        function providerSetup(item) {
            const section = createElement("section", null, "space-y-2");
            section.append(note("Detecting your DNS provider…"));
            if (!providerLookups.has(item.id)) {
                providerLookups.set(item.id, post(path + "/domains/" + item.id + "/setup").catch(() => {
                    providerLookups.delete(item.id);
                    return {};
                }));
            }
            void providerLookups.get(item.id).then(({ provider, zone, dashboardUrl, connectUrl }) => {
                if (!section.isConnected || !dialog.open) return;
                section.replaceChildren(note(provider ? `${provider} manages DNS for ${zone}.`
                    : "Use the records below at the provider that manages your DNS."));
                const consent = safeURL(connectUrl);
                const dashboard = safeURL(dashboardUrl);
                if (consent) {
                    section.append(link(`Connect with ${provider}`, consent),
                        note("Review and approve the records at your DNS provider."));
                } else if (dashboard) {
                    const manage = link(`Open ${provider} DNS`, dashboard);
                    manage.target = "_blank";
                    manage.rel = "noopener noreferrer";
                    section.append(manage);
                }
            });
            return section;
        }

        function showDNS(item) {
            const ownership = item.records.find(record => record.type === "TXT");
            const cname = item.target && item.records.find(record => record.type === "CNAME");
            const address = item.ipv4 && { type: "A", name: item.name, value: item.ipv4 };
            const records = [];
            if (ownership && !item.verifiedAt) records.push(recordCard(ownership, "Ownership verification"));
            if (address || cname) {
                records.push(note("Add one routing record at your DNS provider. Use DNS-only mode and remove conflicting A, AAAA, or CNAME records for this hostname."));
                if (address) records.push(recordCard(address, "Root domain or subdomain"));
                if (cname) records.push(recordCard(cname, "Subdomain"));
            } else {
                records.push(note("Deploy this service to get its routing records."));
            }
            const controls = createElement("footer", null, "flex flex-wrap gap-2 border-t border-neutral-200 pt-4 dark:border-white/10");
            controls.append(button("Refresh status", () => void dialogAction(async () => {
                await refreshDomain(item.id);
                notify("Domain status refreshed.");
            })));
            if (canEdit && workerOnline && data.available && item.status !== "verifying") {
                controls.append(button("Check DNS", () => void dialogAction(async () => {
                    await mutate("POST", path + "/domains/" + item.id + "/verify");
                    item.status = "verifying";
                    item.detail = "";
                    render();
                    showDNS(item);
                    notify("DNS check queued.");
                }), { primary: !active(item) }));
            }
            openDialog(item.name, badge(item),
                ...(item.detail ? [note(item.detail)] : []),
                values([["Ownership", item.verifiedAt ? "Verified" : "Pending"],
                    ["HTTPS", active(item) ? "Active" : item.status === "verified" ? "Provisioning" : "Pending"],
                    ["Last checked", dateLabel(item.checkedAt)],
                    ...(active(item) && item.certificateExpiresAt ? [["Certificate expires", dateLabel(item.certificateExpiresAt)]] : [])]),
                ...(canEdit && !active(item) ? [providerSetup(item)] : []), ...records, controls);
        }

        async function refreshDomain(id) {
            data = await read("/domains");
            render();
            const item = data.items.find(item => item.id === id && item.status !== "deleting");
            if (item) showDNS(item);
            else dialog.close();
        }

        function addDomain() {
            const input = field("name", "Domain name", { required: true });
            Object.assign(input.querySelector("input"), {
                placeholder: "app.example.com", maxLength: 254, autocomplete: "off", spellcheck: false,
            });
            openDialog("Add domain", note("Enter a root domain or subdomain you control."),
                form([input], "Add domain", ({ name }) => void dialogAction(async () => {
                    const { item } = await mutate("POST", path + "/domains", { name: name.trim() });
                    data.items.push(item);
                    render();
                    showDNS(item);
                    notify("Domain added. Configure DNS to activate it.");
                })));
        }

        function render() {
            const refresh = button("Refresh status", () => void run(async () => {
                data = await read("/domains");
                render();
                requestAnimationFrame(() => panel.querySelector("[data-domain-refresh]")?.focus());
                notify("Domain status refreshed.");
            }));
            refresh.dataset.domainRefresh = "";
            const custom = settingsCard("Custom domains", "resource-custom-domains");
            const header = custom.querySelector("header");
            header.classList.add("flex-wrap", "gap-2");
            const actions = createElement("div", null, "flex flex-wrap gap-2");
            actions.append(refresh);
            if (canEdit) {
                const add = button("Add domain", addDomain, { primary: true });
                add.setAttribute("aria-haspopup", "dialog");
                actions.append(add);
            }
            header.append(actions);
            const body = custom.querySelector(".application-settings-section-body");
            if (!data.items.length) body.append(note("No custom domains yet."));
            for (const item of data.items) {
                const row = createElement("div", null, "flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3 last:border-b-0 last:pb-0 dark:border-white/10");
                const info = createElement("div", null, "min-w-0 space-y-1");
                info.append(createElement("p", item.name, "wrap-anywhere font-semibold"), badge(item));
                const controls = createElement("div", null, "flex flex-wrap gap-2");
                if (item.status !== "deleting") {
                    const dns = button(active(item) ? "View DNS" : "Configure DNS", () => showDNS(item));
                    dns.setAttribute("aria-haspopup", "dialog");
                    controls.append(dns);
                    const domainURL = active(item) && safeURL("https://" + item.name);
                    if (domainURL) {
                        const visit = link("Open domain", domainURL);
                        visit.target = "_blank";
                        visit.rel = "noopener noreferrer";
                        controls.append(visit);
                    }
                    if (canEdit) controls.append(button("Remove", () => {
                        openDialog("Remove domain", note(`Remove ${item.name} from ${service.name}? Openstead will remove its route.`),
                            button("Remove domain", () => void dialogAction(async () => {
                                await mutate("DELETE", path + "/domains/" + item.id, { confirm: item.name });
                                item.status = "deleting";
                                dialog.close();
                                render();
                                panel.querySelector("[data-domain-refresh]").focus();
                                notify("Domain removal queued.");
                            })));
                    }));
                }
                row.append(info, controls);
                body.append(row);
            }
            if (data.items.length && !workerOnline) body.append(note("DNS checks and route changes resume when the deployment worker is available."));

            const publicURL = safeURL(data.platformUrl);
            const hostname = publicURL ? new URL(publicURL).hostname : "";
            const platformAddress = publicURL && data.platformEnabled
                ? link(hostname, publicURL)
                : note(hostname || "Deploy this service to get an Openstead address.");
            platformAddress.classList.add("normal-case!", "wrap-anywhere");
            const platform = settingsCard("Openstead subdomain", "resource-platform-domain", platformAddress);
            const platformBody = platform.querySelector(".application-settings-section-body");
            if (hostname) platformBody.append(note(data.platformEnabled ? "Enabled" : "Disabled"));
            const platformBusy = ["queued", "running"].includes(data.platformStatus);
            if (platformBusy) platformBody.append(note("Updating the Openstead subdomain…"));
            if (data.platformError) platformBody.append(note(data.platformError));
            if (hostname && canEdit && workerOnline && !platformBusy) {
                const toggle = button(data.platformEnabled ? "Disable subdomain" : "Enable subdomain", () => {
                    if (data.platformEnabled && !confirm("Disable the Openstead subdomain? Your custom domains will remain active.")) return;
                    save("PATCH", "", { configuration: { platformDomainEnabled: !data.platformEnabled } },
                        "Subdomain update queued.", domains);
                });
                toggle.disabled = data.platformEnabled && !data.items.some(active);
                platformBody.append(toggle);
                if (toggle.disabled) platformBody.append(note("Activate HTTPS on a custom domain before disabling the Openstead subdomain."));
            }
            panel.replaceChildren(custom, platform);
        }

        render();
        if (query.has("dnsDomain")) {
            const item = data.items.find(item => item.id === query.get("dnsDomain") && item.status !== "deleting");
            const current = new URL(location.href);
            for (const key of ["dnsDomain", "error", "error_description"]) current.searchParams.delete(key);
            history.replaceState(history.state, "", current);
            if (item) showDNS(item);
            query.delete("dnsDomain");
        }
    }

    async function backups() {
        const data = await read("/backups");
        const manage = writable && workerOnline && capabilities.backups && ["admin", "owner"].includes(role);
        panel.replaceChildren(table(["Backup", "Status", "Created", "Actions"], (data.items ?? []).map(item => {
            const actions = createElement("div", null, "flex flex-wrap gap-2");
            if (manage && item.status === "complete" && (!item.expiresAt || new Date(item.expiresAt) > new Date())) {
                actions.append(button("Request download", () => void run(async () => {
                    const { requestId } = await post(path + "/backups/" + item.id + "/download", {});
                    const check = button("Check download", () => void run(async () => {
                        const result = await read("/backups/" + item.id + "/download/" + requestId);
                        const target = safeURL(result.url);
                        if (target) check.replaceWith(link("Download backup", target));
                        else status.textContent = result.error || `Download ${result.state}.`;
                    }));
                    actions.append(check);
                })));
                const restore = createElement("details");
                restore.append(createElement("summary", "Restore", "button cursor-pointer"), form([
                    field("name", "New database name", { required: true }), field("confirm", "Type " + service.name + " to confirm", { required: true }),
                ], "Restore to new database", payload => void run(async () => {
                    const result = await post(path + "/backups/" + item.id + "/restore", payload, crypto.randomUUID());
                    await backups();
                    status.textContent = result.checkoutRequired ? "Recovery saved and awaiting approval." : "Recovery queued.";
                })));
                actions.append(restore);
            }
            return [item.name ?? item.id, item.status, item.createdAt ? date.format(new Date(item.createdAt)) : null, actions];
        }), data.reason ?? "No database backups yet."));
        if (!capabilities.backups) panel.prepend(note("Backup creation, downloads, and restores are unavailable in this environment."));
        if (data.restores?.length) panel.append(title("Recoveries"), table(["Database", "Status", "Created"], data.restores.map(item => [
            link(item.name, urlFor("/onboarding", { step: "openstead-service", workspace: workspaceId, service: item.serviceId })),
            item.status, date.format(new Date(item.createdAt)),
        ])));
        if (manage && data.available) panel.append(button("Create backup", () =>
            save("POST", "/backups", {}, "Backup queued.", backups), { primary: true }));
    }

    async function connections() {
        panel.replaceChildren(await connectionDetails());
    }

    async function connectionDetails() {
        const data = await read("/connections");
        const content = createElement("div", null, "space-y-3");
        if (!data.available) {
            content.append(note(data.detail || "Connection details appear after the database is deployed."));
            return content;
        }
        content.append(note("Use the private connection string from services on this database’s private network."),
            values([["Private host", data.internalHost], ...(service.internalPort ? [["Port", service.internalPort]] : [])]));
        if (writable && capabilities.commands && service.kind === "mysql") {
            content.append(button("Open phpMyAdmin", () => void run(async () => {
                const result = await post(path + "/phpmyadmin", {});
                if (result.state !== "ready") {
                    status.textContent = result.detail || "Preparing the database manager. Try again in a moment.";
                    return;
                }
                const target = new URL(safeURL(result.launchUrl));
                if (target.protocol !== "https:" || target.pathname !== "/_runivo/launch") throw new Error("Invalid database manager destination.");
                const launch = createElement("form");
                launch.action = target.href;
                launch.method = "POST";
                const ticket = createElement("input");
                ticket.type = "hidden";
                ticket.name = "ticket";
                ticket.value = result.ticket;
                launch.append(ticket);
                panel.append(launch);
                launch.submit();
            })));
        }
        if (writable && data.credentialsAvailable) {
            const credentialsPanel = createElement("div", null, "space-y-3");
            const reveal = button("Reveal connection string", () => void run(async () => {
                const { credentials } = await post(path + "/connections/reveal", {});
                if (!credentials.url) {
                    credentialsPanel.append(note("The database has no connection string yet."));
                    return;
                }
                const string = createElement("div", null, "flex flex-wrap gap-2");
                string.append(createElement("code", credentials.url, "min-w-0 flex-1 rounded-lg border border-neutral-200 p-2 font-mono text-sm [overflow-wrap:anywhere] dark:border-white/10"),
                    button("Copy connection string", async () => {
                        try {
                            await navigator.clipboard.writeText(credentials.url);
                            notify("Connection string copied.");
                        } catch {
                            notify("Select and copy the connection string manually.", "danger");
                        }
                    }));
                const keys = [["Database", credentials.database], ["Username", credentials.user], ["Password", credentials.password]];
                credentialsPanel.append(title("Private connection string"), string,
                    values(keys.filter(([, value]) => value)), button("Hide credentials", () => {
                        credentialsPanel.replaceChildren();
                        reveal.hidden = false;
                        reveal.focus();
                    }));
                reveal.hidden = true;
                credentialsPanel.querySelector("button").focus();
            }));
            content.append(reveal, credentialsPanel);
        } else if (writable) {
            content.append(note("Application credentials are unavailable for this database."));
        }
        return content;
    }

    async function runs() {
        const data = await read("/runs");
        panel.replaceChildren(table(["Run", "Status", "Started", "Output"], (data.items ?? []).map(item => [
            item.kind, item.status, item.startedAt ? date.format(new Date(item.startedAt)) : null,
            createElement("pre", item.output || "—", "max-h-40 max-w-xl overflow-auto whitespace-pre-wrap break-all"),
        ]), data.reason ?? "No runs yet."));
    }

    function danger() {
        panel.replaceChildren(note("Archiving preserves the configuration. Deleting the resource requests removal from Openstead."));
        if (!writable) return;
        const action = service.archived ? "restore" : "archive";
        panel.append(button(service.archived ? "Restore service" : "Archive service", () => {
            if (confirm(`Confirm ${action} for ${service.name}?`))
                save("POST", "/" + action, {}, service.archived ? "Service restored." : "Service archived.",
                    () => location.reload());
        }));
        panel.append(form([field("confirm", "Type " + service.name + " to confirm", { required: true })], "Delete service",
            data => void run(async () => {
                if (data.confirm !== service.name) throw new Error("Enter the service name to confirm deletion.");
                await mutate("DELETE", path, data, crypto.randomUUID());
                location.assign((breadcrumb.querySelector("[data-resource-environment][href]")
                    ?? breadcrumb.querySelector("[data-resource-project]")).href);
            })));
    }

    async function events() {
        const data = await read(urlFor("/events", { limit: "50", ...(query.get("cursor") && { cursor: query.get("cursor") }) }));
        panel.replaceChildren(table(["Time", "Actor", "Event"], data.events.map(item =>
            [date.format(new Date(item.createdAt)), item.actor, item.description]), "No service activity yet."));
        if (data.page?.nextCursor) panel.append(link("Older events", href("events", { cursor: data.page.nextCursor })));
    }

    async function scheduledTasks() {
        const data = await read("/jobs");
        panel.replaceChildren(table(["Name", "Command", "Timeout", ""], data.items.map(item => [
            item.name, item.configuration.command, `${item.configuration.timeoutSeconds} seconds`,
            writable && workerOnline ? button("Run", () => save("POST", "/runs", {
                command: item.configuration.command, timeoutSeconds: item.configuration.timeoutSeconds,
            }, "Run queued.", () => location.assign(href("runs")))) : "—",
        ]), "No tasks configured."));
        if (writable) panel.append(form([field("name", "Name", { required: true }), field("command", "Command", { required: true }),
            field("timeoutSeconds", "Timeout (seconds)", { value: 3600, type: "number", required: true })],
        "Add task", ({ name, command, timeoutSeconds }) => save("POST", "/jobs", {
            name, configuration: { command, timeoutSeconds: Number(timeoutSeconds) },
        }, "Task saved.", scheduledTasks)));
    }

    async function persistentStorage() {
        const data = await read("/disks");
        panel.replaceChildren(table(["Name", "Mount Path", "Size"], data.items.map(item =>
            [item.name, item.configuration.mountPath, item.configuration.sizeGb + " GB"]), "No persistent disks configured."));
        if (writable && !data.items.length) panel.append(form([
            field("name", "Name", { required: true }), field("mountPath", "Mount path", { value: "/var/data", required: true }),
            field("sizeGb", "Size (GB)", { value: "5", type: "number", required: true }),
        ], "Add storage", ({ name, mountPath, sizeGb }) => save("POST", "/disks",
            { name, configuration: { mountPath, sizeGb: Number(sizeGb) } }, "Storage configuration saved.", persistentStorage)));
    }

    async function previews() {
        const data = await read("/previews");
        panel.replaceChildren(table(["Source", "Branch", "Status", "Expires", "Preview URL", "Resource"], data.items.map(item => [
            item.repairOf ? link("Repair preview", href("deployments", { deployment: item.repairOf })) : "#" + item.pullRequest, item.branch, item.status, date.format(new Date(item.expiresAt)),
            item.status === "live" && safeURL(item.url) ? link(new URL(item.url).hostname, item.url) : "—",
            item.serviceId ? link("Preview settings", urlFor("/onboarding", {
                step: "openstead-service", workspace: workspaceId, service: item.serviceId,
            })) : "—",
        ]), data.reason ?? "No previews yet."));
        if (!writable || !workerOnline) return;
        panel.append(form([field("pullRequest", "Pull request number", { required: true, type: "number" })],
            "Create preview", ({ pullRequest }) => save("POST", "/previews", { pullRequest: Number(pullRequest) },
                "Preview requested.", previews)));
    }

    async function security() {
        const data = await read("/security");
        panel.replaceChildren(note(data.reason || "Open a GitHub pull request to update the Node.js runtime."));
        if (data.available) panel.append(values([["Available Node.js series", data.series.join(", ")]]));
        if (data.available && writable) panel.append(form([field("major", "Node.js series", {
            value: String(data.series[0]), options: data.series.map(item => [String(item), String(item)]),
        })], "Open update pull request", ({ major }) => void run(async () => {
            const result = await post(path + "/security", { major: Number(major) });
            const target = safeURL(result.url);
            if (target) panel.append(link("View update pull request", target));
        })));
    }

    async function advanced() {
        const config = service.configuration;
        const health = ["web", "private"].includes(service.kind);
        panel.replaceChildren(values([["Health", service.healthStatus], ["Last checked",
            service.healthCheckedAt ? date.format(new Date(service.healthCheckedAt)) : "—"]]));
        if (!writable) return;
        const controls = [];
        if (health) controls.push(field("healthCheckPath", "Health Check Path", { value: config.healthCheckPath }));
        if (config.sourceType === "repository" && config.repository) {
            controls.push(field("autoDeploy", "Automatic deployments", { value: config.autoDeploy,
                options: [["off", "Off"], ["commit", "On commit"], ["checks", "After checks pass"]] }));
            if (website.has(service.kind)) controls.push(field("previewMode", "Preview deployments", {
                value: config.previewMode, options: [["off", "Off"], ["manual", "Manual"], ["automatic", "Automatic"]],
            }));
        }
        if (controls.length) panel.append(form(controls, "Save", configuration => save("PATCH", "",
            { configuration }, "Advanced settings saved.", async () => {
                ({ service } = await read(""));
                await advanced();
            })));
    }

    async function terminal() {
        if (!workerOnline || !service.liveDeploymentId) {
            panel.replaceChildren(note("Terminal access requires a running resource and an available deployment worker."));
            return;
        }
        const { instances } = await read("/terminal");
        const state = note("Disconnected.");
        state.setAttribute("role", "status");
        const host = createElement("div", null, "h-96 overflow-hidden rounded-lg");
        panel.replaceChildren(state);
        panel.append(form([field("instance", "Service instance", { value: "",
            options: [["", "Automatic"], ...instances.map(item => [item, item.slice(0, 12)])] })],
        "Connect", ({ instance }) => void run(async () => {
            if (!window.opensteadTerminal) throw new Error("The terminal could not load. Reload this page.");
            panel.replaceChildren(state, host);
            const disconnect = await window.opensteadTerminal({
                host, status: state, instance,
                open: payload => post(path + "/terminal", payload),
                read: (id, after) => read(urlFor("/terminal/" + id, { after })),
                input: (id, payload) => post(path + "/terminal/" + id + "/input", payload),
                close: id => mutate("DELETE", path + "/terminal/" + id),
            });
            panel.append(button("Disconnect", () => void run(async () => {
                await disconnect();
                await terminal();
            })));
        })));
    }

    function updateHeading() {
        select("name").textContent = service.name;
        breadcrumb.querySelector("[data-resource-crumb-name]").textContent = service.name;
        const state = (service.status || "draft").replaceAll("_", " ");
        const statuses = { ready: "Running", live: "Running", suspended: "Stopped", failed: "Failed", draft: "Not deployed" };
        breadcrumb.querySelector("[data-resource-context]").textContent = statuses[state] || state[0].toUpperCase() + state.slice(1);
        document.title = service.name + " | Openstead";
        const color = ["ready", "live"].includes(state) ? "bg-emerald-500"
            : ["failed", "unavailable"].includes(state) ? "bg-red-500" : "bg-neutral-400";
        breadcrumb.querySelector("[data-resource-dot]").className = "size-1.5 rounded-full " + color;
    }

    function renderSummary(projectName, projectURL, appURL, tabs, active) {
        const summaryLink = (label, url, className = "openstead-flow-link") => {
            const item = createElement("a", label, className);
            item.href = url;
            return item;
        };
        select("summary-name").textContent = service.name;
        select("summary-project").href = projectURL;
        select("summary-project-name").textContent = projectName;
        const state = service.status || "draft";
        const labels = { live: "Running", ready: "Running", draft: "Not deployed", suspended: "Stopped", unknown: "Health unknown" };
        select("summary-state").textContent = labels[state] ?? state.replaceAll("_", " ");
        select("summary-state").dataset.running = String(state === "live" || state === "ready");
        const liveRelease = service.liveDeploymentId;
        const release = select("summary-release");
        release.textContent = "";
        if (recordId.test(liveRelease)) {
            const label = "Active release " + (service.deployedCommitSha || liveRelease).slice(0, 8);
            release.append(summaryLink(label, href("deployments", { deployment: liveRelease })));
        } else {
            release.textContent = "No active release";
        }
        const latest = service.deploymentId;
        if (latest !== liveRelease && recordId.test(latest)) {
            const failure = service.displayStatus === "failed";
            release.append(summaryLink(failure ? "Review failed deployment" : "Latest deployment",
                href("deployments", { deployment: latest })));
        }
        const app = select("summary-app");
        app.hidden = !appURL || !website.has(service.kind) || !recordId.test(liveRelease);
        if (!app.hidden) {
            app.href = appURL;
            app.textContent = new URL(appURL).hostname;
        }
        const overviewTabs = [["general", "Overview"], ["deployments", "Deployments"], ["logs", "Runtime logs"],
            ["environment", "Variables"], ["domains", "Domains"]];
        const tabList = select("summary-tabs");
        tabList.replaceChildren();
        for (const [key, label] of overviewTabs) {
            if (!tabs.has(key)) continue;
            const item = summaryLink(label, href(key), "openstead-flow-tab");
            if (key === active) item.setAttribute("aria-current", "page");
            tabList.append(item);
        }
        select("summary").hidden = false;
    }

    function renderNavigation(tabs, active) {
        const groups = [
            ["Settings", ["general", "domains", "environment", "secret-files", "disks", "connections", "advanced"]],
            ["Observe & troubleshoot", ["logs", "deployments", "build-logs", "usage", "analytics", "security", "events", "terminal"]],
            ["Deploy", ["previews"]],
            ["Automation", ["jobs", "runs", "backups"]],
            ["Danger Zone", ["danger"]],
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
        if (!recordId.test(serviceId) || (workspaceId && !recordId.test(workspaceId))) {
            placeholder.hidden = true;
            status.textContent = "Choose a service from Projects.";
            return;
        }
        status.textContent = "";
        placeholder.hidden = false;
        try {
            const overviewURL = urlFor("/api/v1/console", { mode: "overview", strict: "1",
                ...(workspaceId ? { workspace: workspaceId } : { service: serviceId }) });
            const scope = workspaceId ? null : await request(overviewURL);
            workspaceId = scope?.selected || workspaceId;
            if (!recordId.test(workspaceId)) throw new Error("Service unavailable.");
            workspacePath = `/api/v1/workspaces/${workspaceId}`;
            path = workspacePath + `/services/${serviceId}`;
            const [overview, details, catalog] = await Promise.all([
                scope || request(overviewURL),
                read(""), request("/api/v1/catalog"),
            ]);
            ({ capabilities, regions } = catalog);
            service = details.service;
            if (overview.accessError || overview.selected !== workspaceId) throw new Error(overview.accessError || "Service unavailable.");
            if (location.pathname === "/onboarding") {
                query.delete("workspace");
                query.delete("service");
                query.delete("step");
                history.replaceState(history.state, "", servicePageURL(serviceId, Object.fromEntries(query)));
            }
            role = overview.workspace.role;
            const project = overview.projects.find(item => item.id === service.projectId);
            const env = project?.environments.find(item => item.id === service.environmentId);
            writable = details.permissions?.write ?? (role !== "viewer" && (!env?.protected || ["admin", "owner"].includes(role)));
            workerOnline = capabilities.deployments && capabilities.workerOnline;
            signIn.hidden = true;
            const projectQuery = { workspace: workspaceId, ...(project && { project: project.id }) };
            const projectBreadcrumb = breadcrumb.querySelector("[data-resource-project]");
            projectBreadcrumb.href = urlFor("/projects", projectQuery);
            projectBreadcrumb.textContent = project?.name ?? "Projects";
            const environmentBreadcrumb = breadcrumb.querySelector("[data-resource-environment]");
            environmentBreadcrumb.textContent = env?.name ?? "Unassigned";
            if (project) environmentBreadcrumb.href = urlFor("/projects", { ...projectQuery, environment: env?.id ?? "unassigned" });
            else environmentBreadcrumb.removeAttribute("href");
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
                ["secret-files", ["Secret Files", () => environment({ files: true })]],
                ["events", ["Activity", events]],
                ["usage", ["Usage", usage]],
                ["deployments", ["Deployments", deployments]],
                ["logs", ["Runtime Logs", () => logs("logs")]],
            ]);
            if (!databases.has(service.kind) && service.configuration.sourceType !== "image")
                tabs.set("build-logs", ["Build Logs", () => logs("build-logs")]);
            if (website.has(service.kind)) {
                tabs.set("analytics", ["Analytics", analytics]);
                tabs.set("domains", ["Domains", domains]);
            }
            if (databases.has(service.kind)) {
                tabs.set("backups", ["Backups", backups]);
                if (role !== "viewer") tabs.set("connections", ["Connections", connections]);
            }
            if (capabilities.schedules && ["web", "private", "worker", "cron", "workflow"].includes(service.kind)) {
                tabs.set("runs", ["Runs", runs]);
                tabs.set("jobs", ["Scheduled Tasks", scheduledTasks]);
            }
            if (["web", "private", "worker"].includes(service.kind)) tabs.set("disks", ["Persistent Storage", persistentStorage]);
            if (["web", "static", "worker", "cron"].includes(service.kind)) tabs.set("security", ["Security", security]);
            if (["web", "private"].includes(service.kind) || service.configuration.repository) tabs.set("advanced", ["Advanced", advanced]);
            if (website.has(service.kind) && service.configuration.repository) tabs.set("previews", ["Preview Deployments", previews]);
            if (writable) tabs.set("danger", ["Danger Zone", danger]);
            if (writable && capabilities.shell && ["web", "private", "worker", "postgres", "mysql", "redis"].includes(service.kind))
                tabs.set("terminal", ["Terminal", terminal]);
            const requested = query.get("tab") === "compute" ? "usage" : query.get("tab");
            const active = tabs.has(requested) ? requested : releaseId ? "deployments" : "general";
            renderSummary(project?.name ?? "All projects", projectBreadcrumb.href, appURL, tabs, active);
            renderNavigation(tabs, active);
            select("layout").hidden = false;
            status.textContent = "";
            if (query.get("capacity") === "full" && !service.deploymentId) {
                status.textContent = "Database saved as a draft. This location needs more capacity before it can deploy.";
            }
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
        } finally {
            placeholder.hidden = true;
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
