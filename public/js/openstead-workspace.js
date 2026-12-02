import { mutate, post, recordId, request } from "./openstead-api.js";
import { passkeysSupported, registerPasskey, authenticatePasskey } from "./openstead-passkeys.js";
import { openBillingDestination, renderBilling } from "./openstead-billing.js";
import { button, createElement, field, form, link, safeURL, table, urlFor, values } from "./openstead-ui.js";

const labels = {
    settings: "General", "new-team": "New Team", billing: "Billing", "workspace-danger": "Danger Zone", members: "Members", activity: "Audit log", usage: "Usage",
    analytics: "Analytics", security: "Security", github: "GitHub", "env-groups": "Shared Variables",
    notifications: "Notifications", templates: "Templates", blueprints: "Blueprints", storage: "Object Storage",
    webhooks: "Webhooks", observability: "Log & Metrics Drains", registry: "Registries",
    "private-links": "Private Links", "dedicated-ips": "Dedicated IPs", profile: "Profile", "api-keys": "API Tokens", "account-security": "Account Security", help: "Help",
};
const integrationKinds = {
    webhooks: [["webhook", "Webhook"], ["slack", "Slack"], ["discord", "Discord"]],
    observability: [["log-stream", "Log Stream"], ["metrics-export", "Metrics Export"]],
    registry: [["registry", "Registry"]],
    "private-links": [["private-link", "Private Link"]],
    "dedicated-ips": [["dedicated-ip", "Dedicated IP"]],
};
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const displayDate = date => date ? new Date(date).toLocaleString() : "—";
const servicePage = (workspace, service, tab) => urlFor("/onboarding", { step: "openstead-service", workspace, service, tab });

function install(root) {
    const find = key => root.querySelector(`[data-workspace-${key}]`);
    const panel = find("panel");
    const login = find("login");
    const status = find("status");
    const error = find("error");
    const query = new URLSearchParams(location.search);
    const tab = query.get("tab") || "settings";
    const workspaceId = query.get("workspace");
    const itemId = recordId.test(query.get("id")) ? query.get("id") : "";
    const heading = title => createElement("h2", title, "text-sm font-semibold");
    const note = text => createElement("p", text, "text-sm text-neutral-500 dark:text-fg-dim");
    let overview;
    let workspace;
    let path;
    let admin;
    let writable;
    let busy = false;
    const read = suffix => request(path + suffix);
    const href = (section, params = {}) => urlFor("/onboarding", { step: "openstead-workspace", tab: section, workspace: workspace.id, ...params });
    const projectLink = id => urlFor("/projects", { workspace: workspace.id, project: id });
    const confirmed = (label, expected) => prompt(label) === expected;

    async function run(action) {
        if (busy) return;
        busy = true;
        status.textContent = "";
        error.hidden = true;
        panel.inert = login.inert = true;
        root.setAttribute("aria-busy", "true");
        try {
            await action();
        } catch (failure) {
            status.textContent = "";
            if (failure.status === 401) login.hidden = false;
            else {
                error.textContent = failure.message;
                error.hidden = false;
            }
        } finally {
            const placeholder = find("loading");
            if (placeholder) placeholder.hidden = true;
            panel.inert = login.inert = false;
            root.removeAttribute("aria-busy");
            busy = false;
        }
    }

    function save(method, suffix, payload, refresh, message = "Saved.") {
        void run(async () => {
            await mutate(method, path + suffix, payload);
            await refresh();
            status.textContent = message;
        });
    }

    let billingChecksRemaining = query.get("checkout") === "complete" ? 8 : 0;
    async function billing() {
        const section = panel.querySelector("[data-openstead-billing]");
        if (!admin) {
            section.querySelector("[data-billing-content]").hidden = true;
            section.querySelector("[data-billing-access]").hidden = false;
            section.hidden = false;
            return;
        }
        const summary = await read("/billing");
        const awaitingStripe = billingChecksRemaining > 0 && summary.plan !== "pro";
        const open = kind => () => void run(async () => {
            const { url } = await post(path + "/billing/" + kind, {});
            openBillingDestination(url, kind);
        });
        let unlock;
        if (summary.trial?.status === "limited") {
            const bootstrap = await request("/api/bootstrap");
            if (bootstrap.providers.includes("github")) {
                unlock = () => void run(async () => {
                    const { csrfToken } = await request("/api/bootstrap");
                    const redirect = document.createElement("form");
                    redirect.method = "POST";
                    redirect.action = "/openstead-api/api/auth/browser/v1/auth/provider/redirect";
                    const callback = new URL("/auth/callback", location.origin);
                    callback.searchParams.set("next", href("billing"));
                    for (const [name, value] of Object.entries({
                        provider: "github", process: "connect", callback_url: callback.href, csrfmiddlewaretoken: csrfToken,
                    })) {
                        const input = document.createElement("input");
                        Object.assign(input, { type: "hidden", name, value });
                        redirect.append(input);
                    }
                    document.body.append(redirect);
                    redirect.submit();
                });
            }
        }
        renderBilling(section, summary, awaitingStripe, { checkout: open("checkout"), portal: open("portal"), unlock });
        if (awaitingStripe) {
            billingChecksRemaining--;
            setTimeout(() => {
                if (root.isConnected) void run(billing);
            }, 2500);
        } else if (query.get("checkout") === "complete") {
            if (summary.plan !== "pro") status.textContent = "Your payment is still being confirmed. Refresh Billing to check again.";
            else status.textContent = "Pro is active.";
            const current = new URL(location.href);
            current.searchParams.delete("checkout");
            history.replaceState(history.state, "", current);
            query.delete("checkout");
        }
    }

    async function settings() {
        const { workspace: record } = await read("");
        const form = panel.querySelector("[data-team-general]");
        const fields = form.elements;
        const configuration = record.configuration;
        const region = fields.namedItem("defaultRegion");
        region.replaceChildren(...overview.catalog.regions.map(({ name, id }) => new Option(name, id)));
        if (!Array.from(region.options).some(option => option.value === configuration.defaultRegion)) {
            region.add(new Option(configuration.defaultRegion, configuration.defaultRegion));
        }
        const requireMfa = fields.namedItem("requireMfa");
        const canEnforceMfa = record.entitlements?.features?.["enforce-mfa"] || configuration.requireMfa;
        const { name, id } = record;
        const fieldValues = { ...configuration, name };
        for (const input of fields) {
            if (!input.name) continue;
            input.value = fieldValues[input.name] ?? "";
            input.disabled = !admin;
        }
        const avatar = form.querySelector("[data-team-avatar]");
        const avatarColor = fields.namedItem("avatarColor");
        avatar.textContent = [...name][0]?.toUpperCase() ?? "";
        avatar.style.backgroundColor = avatarColor.value;
        avatarColor.onchange = () => { avatar.style.backgroundColor = avatarColor.value; };
        requireMfa.disabled = !admin || !canEnforceMfa;
        form.querySelector("[data-team-mfa-hint]").textContent = canEnforceMfa
            ? "Set up two-factor authentication in Account Security before requiring it for your workspace."
            : "Workspace two-factor enforcement requires Pro.";
        form.querySelector("[data-team-id]").textContent = id;
        form.querySelector("[data-team-account-security]").href = href("account-security");
        form.querySelector("[data-team-save]").hidden = !admin;
        form.onsubmit = event => {
            event.preventDefault();
            if (!admin) return;
            const { name, requireMfa, ...configuration } = Object.fromEntries(new FormData(form));
            if (requireMfa !== undefined) configuration.requireMfa = requireMfa === "true";
            save("PATCH", "", { name, configuration }, settings, "Workspace settings saved.");
        };
        form.hidden = false;
        panel.querySelector("[data-team-documents]").hidden = false;
        panel.querySelector("[data-team-export]").onclick = () => void run(exportConfiguration);
        find("context").textContent = name;
        find("select").selectedOptions[0].textContent = name;
    }

    async function exportConfiguration() {
        const environmentGroups = [];
        let cursor;
        do {
            const { groups, page } = await read(urlFor("/env-groups", { limit: 200, ...(cursor && { cursor }) }));
            environmentGroups.push(...groups.map(({ id, name, environmentId, serviceIds }) => ({
                id, name, environmentId, serviceIds,
            })));
            cursor = page?.nextCursor;
        } while (cursor);
        const inventory = {
            workspace: { id: workspace.id, name: find("context").textContent },
            projects: overview.projects.map(({ id, name, environments }) => ({
                id, name, environments: environments.map(({ id, name, protected: isProtected, isolated }) => ({
                    id, name, protected: isProtected, isolated,
                })),
            })),
            services: overview.services.map(({ id, name, kind, projectId, environmentId }) => ({
                id, name, kind, projectId, environmentId,
            })),
            environmentGroups,
            exportedAt: new Date().toISOString(),
        };
        const download = document.createElement("a");
        download.href = URL.createObjectURL(new Blob([JSON.stringify(inventory, null, 2)], { type: "application/json" }));
        download.download = "openstead-workspace-inventory.json";
        download.click();
        setTimeout(() => URL.revokeObjectURL(download.href), 1000);
        status.textContent = "Configuration exported.";
    }

    async function workspaceDanger() {
        const container = panel.querySelector("[data-team-danger]");
        const danger = container.querySelector("[data-team-danger-zone]");
        const owner = workspace.role === "owner";
        if (owner) {
            const { members } = await read("/members");
            const candidates = members.filter(item => item.role !== "owner");
            if (candidates.length) {
                const transfer = container.querySelector("[data-team-transfer]");
                const member = transfer.elements.namedItem("member");
                member.replaceChildren(new Option("Select a member", ""),
                    ...candidates.map(item => new Option(item.email, item.id)));
                transfer.onsubmit = event => {
                    event.preventDefault();
                    const { confirm, member } = Object.fromEntries(new FormData(transfer));
                    void run(async () => {
                        await mutate("POST", path + "/members/" + member + "/transfer", { confirm });
                        location.assign(href("members"));
                    });
                };
                container.querySelector("[data-team-ownership]").hidden = false;
            }
        }
        danger.querySelector("[data-team-danger-description]").textContent = owner
            ? "Permanently delete this workspace. Remove its services before deleting it."
            : "Leave this workspace. You will need a new invitation to return.";
        danger.querySelector("button").textContent = owner ? "Delete workspace" : "Leave workspace";
        danger.addEventListener("openstead-workspace-confirm", async event => {
            const form = event.detail;
            const feedback = form.querySelector("[data-team-danger-error]");
            const submit = form.querySelector("button[type=submit]");
            if (submit.disabled) return;
            feedback.hidden = true;
            const { confirm } = Object.fromEntries(new FormData(form));
            if (confirm !== workspace.name) {
                feedback.textContent = "Enter the exact workspace name to confirm.";
                feedback.hidden = false;
                return;
            }
            submit.disabled = true;
            try {
                await mutate(owner ? "DELETE" : "POST", path + (owner ? "" : "/members/me/leave"), { confirm });
                const next = overview.workspaces.find(item => item.id !== workspace.id);
                location.assign(next ? href("settings", { workspace: next.id }) : "/projects");
            } catch (failure) {
                feedback.textContent = failure.message;
                feedback.hidden = false;
                submit.disabled = false;
            }
        });
        container.hidden = false;
    }

    async function members() {
        const { members } = await read("/members");
        const roles = [["developer", "Developer"], ["viewer", "Viewer"]];
        if (workspace.role === "owner") roles.push(["admin", "Admin"]);
        panel.replaceChildren(table(["Name", "Email", "Role", "MFA", "Actions"], members.map(member => {
            const actions = createElement("div", null, "flex flex-wrap gap-2");
            if (admin && member.role !== "owner" && (member.role !== "admin" || workspace.role === "owner")) {
                const box = createElement("details");
                box.append(createElement("summary", "Change role", "button cursor-pointer"), form([
                    field("role", "Role", { value: member.role, options: roles }),
                ], "Save", data => save("PATCH", "/members/" + member.id, data, members)));
                actions.append(box, button("Remove", () => {
                    if (confirmed("Type the member’s email to remove them.", member.email))
                        save("DELETE", "/members/" + member.id, { confirm: member.email }, members, "Member removed.");
                }));
            }
            return [member.name, member.email, member.role, member.mfaEnabled ? "Enabled" : "Off", actions];
        })));
        if (!admin) return;
        const { invitations } = await read("/invitations");
        panel.append(heading("Invitations"), table(["Email", "Role", "Status", "Expires", ""], invitations.map(item => [
            item.email, item.role, item.status, displayDate(item.expiresAt),
            button("Revoke", () => {
                if (confirm(`Revoke the invitation for ${item.email}?`)) save("DELETE", "/invitations/" + item.id, {}, members, "Invitation revoked.");
            }),
        ]), "No pending invitations."), form([
            field("email", "Email", { type: "email", required: true }), field("role", "Role", { value: "developer", options: roles }),
        ], "Invite", data => {
            save("POST", "/invitations", data, members, "Invitation created.");
        }));
    }

    async function activity() {
        const search = query.get("q")?.slice(0, 200) ?? "";
        const params = { q: search, limit: "50", ...(query.get("cursor") && { cursor: query.get("cursor") }) };
        const data = await read(urlFor("/events", params));
        panel.replaceChildren(form([field("q", "Search activity", { value: search })], "Search",
            ({ q }) => location.assign(href(tab, { q }))),
        table(["Time", "Actor", "Event", "Service"], data.events.map(event => [
            displayDate(event.createdAt), event.actor, event.description,
            event.serviceId ? link("Open service", servicePage(workspace.id, event.serviceId, "events")) : "—",
        ]), "No audit events found."));
        if (data.page?.nextCursor) panel.append(link("Older events", href(tab, { q: search, cursor: data.page.nextCursor })));
        if (admin) panel.append(form([field("start", "Start date", { type: "date", required: true }),
            field("end", "End date", { type: "date", required: true })], "Export CSV",
        data => location.assign(urlFor("/openstead-api" + path + "/events.csv", data))));
    }

    async function usage() {
        const days = ["7", "30", "90"].includes(query.get("days")) ? query.get("days") : "30";
        const { totals, services } = await read(urlFor("/usage", { days }));
        panel.replaceChildren(form([field("days", "Period", { value: days, options: [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] })],
            "Apply", params => location.assign(href(tab, params))), values([
            ["CPU hours", number.format(totals.cpuHours)], ["Memory GiB-hours", number.format(totals.memoryGbHours)],
            ["Storage GiB-hours", number.format(totals.storageGbHours)], ["Build minutes", number.format(totals.buildMinutes)],
        ]), table(["Resource", "CPU hours", "Memory GiB-hours", "Build minutes"], services.map(item => [
            link(item.name, servicePage(workspace.id, item.id, "usage")), number.format(item.cpuHours),
            number.format(item.memoryGbHours), number.format(item.buildMinutes),
        ]), "No usage has been recorded for this period."));
    }

    function monitoring() {
        const candidates = overview.services.filter(item => tab === "analytics" ? ["web", "static"].includes(item.kind)
            : ["web", "static", "worker", "cron"].includes(item.kind));
        panel.replaceChildren(table(["Resource", "Type", "Status"], candidates.map(item => [
            link(item.name, servicePage(workspace.id, item.id, tab)), item.kind, item.displayStatus,
        ]), "No supported resources in this workspace."));
    }

    async function github() {
        const data = await read("/github");
        panel.replaceChildren(table(["Account", "Access", "Status"], data.connections.map(item => [
            safeURL(item.manageUrl) ? link(item.account, item.manageUrl) : item.account, item.selection ?? "—",
            item.suspended ? "Suspended" : "Connected",
        ]), "No GitHub App installations are connected."));
        if (admin) panel.append(link("Connect GitHub from New Resource", urlFor("/onboarding",
            { step: "openstead-deploy", resource: "web", source: "github", workspace: workspace.id })));
        if (!data.available) panel.append(note("GitHub connection is unavailable in this environment."));
    }

    async function notifications() {
        const data = await read("/notifications");
        panel.replaceChildren(values([["Email provider", data.provider]]), table(["Subject", "Recipient", "Status", "Time", "Actions"],
            data.items.map(item => [item.subject, item.recipient, item.status, displayDate(item.createdAt),
                item.status === "failed" ? button("Retry", () => save("POST", "/notifications/" + item.id + "/retry", {}, notifications, "Retry queued.")) : "—"
            ]), "No notifications yet."),
        button("Send test email", () => {
            if (confirm("Queue a test email to your account address?"))
                save("POST", "/notifications/test", {}, notifications, "Test email queued.");
        }, { primary: true }));
    }

    async function sharedVariables() {
        const environmentId = query.get("environment");
        const project = environmentId && overview.projects.find(item =>
            item.environments.some(environment => environment.id === environmentId));
        const environment = project?.environments.find(item => item.id === environmentId);
        if (environmentId && !environment) throw new Error("This environment is unavailable.");
        const { groups } = await read("/env-groups");
        const scoped = environment ? groups.filter(group => group.environmentId === environment.id) : groups;
        const mayWrite = writable && (!environment?.protected || admin);
        const groupHref = params => href(tab, { ...(environment && { environment: environment.id }), ...params });
        if (!itemId) {
            panel.replaceChildren(table(["Group", "Variables", "Services"], scoped.map(group => [
                link(group.name, groupHref({ id: group.id })), group.variables.length, group.serviceIds.length,
            ]), "No shared variable groups."));
            if (environment) panel.prepend(link("Back to " + environment.name,
                urlFor("/projects", { workspace: workspace.id, project: project.id, environment: environment.id })));
            if (mayWrite) panel.append(form([field("name", "Group name", { required: true })], "Create group", data =>
                save("POST", "/env-groups", { ...data, ...(environment && { environmentId: environment.id }) }, sharedVariables)));
            return;
        }
        const group = scoped.find(item => item.id === itemId);
        if (!group) throw new Error("This variable group is unavailable.");
        const suffix = "/env-groups/" + group.id;
        panel.replaceChildren(link("All groups", groupHref()), heading(group.name),
            table(["Key", "State", "Actions"], group.variables.map(variable => [
                variable.key, variable.configured ? "Configured" : "Unset",
                mayWrite ? button("Remove", () => {
                    if (confirm(`Remove ${variable.key} from this group?`))
                        save("DELETE", suffix + "/variables/" + variable.id, {}, sharedVariables);
                }) : "—",
            ]), "No variables configured."));
        if (!mayWrite) return;
        panel.append(form([field("key", "Key", { required: true }), field("value", "Value", { type: "password" })], "Add variable",
            data => save("POST", suffix + "/variables", data, sharedVariables)));
        const picker = createElement("form", null, "space-y-2");
        picker.append(heading("Linked services"));
        for (const service of overview.services.filter(item => !group.environmentId || item.environmentId === group.environmentId)) {
            const label = createElement("label", null, "flex items-center gap-2 text-sm");
            const input = createElement("input");
            input.type = "checkbox";
            input.name = "services";
            input.value = service.id;
            input.checked = group.serviceIds.includes(service.id);
            label.append(input, document.createTextNode(service.name));
            picker.append(label);
        }
        picker.append(button("Save linked services", null, { primary: true, submit: true }));
        picker.addEventListener("submit", event => {
            event.preventDefault();
            save("PATCH", suffix, { serviceIds: new FormData(picker).getAll("services") }, sharedVariables);
        });
        panel.append(picker);
    }

    async function integrations() {
        const kinds = integrationKinds[tab];
        const { integrations: records } = await read("/integrations");
        const filtered = records.filter(record => kinds.some(([kind]) => kind === record.kind));
        panel.replaceChildren(table(["Name", "Type", "Status", "Actions"], filtered.map(item => [
            link(item.name, href(tab, { id: item.id })), item.kind, item.status,
            button("Delete", () => {
                if (confirmed("Type the integration name to delete it.", item.name))
                    save("DELETE", "/integrations/" + item.id, { confirm: item.name }, () => location.assign(href(tab)));
            }),
        ]), "No integrations configured."));
        const record = filtered.find(item => item.id === itemId);
        if (itemId && !record) return;
        const config = record?.configuration ?? {};
        const settings = [field("name", "Name", { value: record?.name, required: true })];
        if (!record && kinds.length > 1) settings.push(field("kind", "Type", { value: kinds[0][0], options: kinds }));
        if (!["private-links", "dedicated-ips"].includes(tab)) {
            settings.push(field("endpoint", "Endpoint URL", { value: config.endpoint, type: "url", required: true }));
        }
        if (tab === "registry") settings.push(field("username", "Username", { value: config.username, required: true }),
            field("password", "Credential", { type: "password", required: !record }));
        if (tab === "webhooks") settings.push(field("events", "Events, comma separated", { value: config.events?.join(", ") }));
        if (tab === "webhooks" && (!record || record.kind === "webhook"))
            settings.push(field("secret", "Signing secret", { type: "password" }));
        if (tab === "observability") settings.push(field("authorization", "Authorization header", { type: "password" }));
        if (tab === "private-links") settings.push(field("serviceName", "Azure Private Link service ID or alias", { value: config.serviceName, required: true }),
            field("port", "Port", { value: config.port ?? 443, type: "number", required: true }));
        if (tab === "dedicated-ips") settings.push(field("region", "Region", { value: config.region ?? "auto",
            options: overview.catalog.regions.map(region => [region.id, region.name]) }));
        panel.append(heading(record ? record.name : "Add integration"), form(settings, "Save", ({ name, kind, ...fields }) => void run(async () => {
            if ("port" in fields) fields.port = Number(fields.port);
            if ("events" in fields) fields.events = fields.events.split(",").map(value => value.trim()).filter(Boolean);
            for (const key of ["password", "secret", "authorization"]) if (fields[key] === "") delete fields[key];
            const result = await mutate(record ? "PATCH" : "POST", path + "/integrations" + (record ? "/" + record.id : ""),
                { name, kind: record?.kind ?? kind ?? kinds[0][0], configuration: fields });
            await integrations();
            if (result.signingSecret) panel.prepend(values([["Copy the signing secret now", result.signingSecret]]));
            status.textContent = "Integration saved.";
        })));
        if (!record) return;
        if (record.detail) panel.append(note(record.detail));
        if (["private-links", "dedicated-ips"].includes(tab)) {
            panel.append(values(Object.entries(record.connection).map(([key, value]) => [key, Array.isArray(value) ? value.join(", ") : String(value)])),
                button("Refresh", () => save("POST", "/integrations/" + record.id + "/refresh", {}, integrations, "Refresh queued.")));
        } else if (tab !== "registry") {
            const integrationPath = "/integrations/" + record.id;
            const { deliveries } = await read(integrationPath + "/deliveries");
            const canSend = ["active", "retrying", "failed"].includes(record.status);
            panel.append(heading("Deliveries"));
            if (canSend) panel.append(button("Send test delivery", () =>
                save("POST", integrationPath + "/test", {}, integrations, "Test delivery queued.")));
            panel.append(table(["Event", "Status", "Created", "Actions"], deliveries.map(item => [
                item.event, item.status, displayDate(item.createdAt),
                canSend && item.status === "failed" ? button("Retry", () =>
                    save("POST", integrationPath + "/retry", { deliveryId: item.id }, integrations, "Delivery queued for retry.")) : "—",
            ]), "No deliveries yet."));
        }
    }

    async function templates() {
        const { templates } = await read("/templates");
        panel.replaceChildren(table(["Template", "Description", "Actions"], templates.map(template => {
            const details = createElement("details");
            if (!admin) return [template.name, template.description, "—"];
            details.append(createElement("summary", "Use template", "button cursor-pointer"),
                form([field("name", "Project name", { required: true })], "Create project", ({ name }) => void run(async () => {
                    const result = await post(path + "/templates/" + encodeURIComponent(template.id) + "/create",
                        { name, deploy: false }, crypto.randomUUID());
                    location.assign(projectLink(result.projectId));
                })));
            return [template.name, template.description, details];
        }), "No templates are available."));
    }

    async function blueprints() {
        const { blueprints: records } = await read("/blueprints");
        panel.replaceChildren(table(["Blueprint", "Repository", "Sync", "Project"], records.map(item => [
            link(item.name, href(tab, { id: item.id })), item.repository, item.syncStatus,
            item.projectId ? link("Open project", projectLink(item.projectId)) : "—",
        ]), "No blueprints configured."));
        if (!writable) return;
        const item = records.find(record => record.id === itemId);
        if (itemId && !item) throw new Error("This blueprint is unavailable.");
        panel.append(heading(item ? item.name : "Create blueprint"), form([
            field("name", "Name", { value: item?.name, required: true }),
            field("manifest", "Manifest YAML", { value: item?.manifest, type: "textarea", required: true }),
        ], "Save", data => save(item ? "PATCH" : "POST", "/blueprints" + (item ? "/" + item.id : ""), data, blueprints)));
        if (item && !item.projectId) panel.append(button("Create project from blueprint", () => void run(async () => {
            const result = await post(path + "/blueprints/" + item.id + "/apply", { deploy: false }, crypto.randomUUID());
            location.assign(projectLink(result.projectId));
        })));
        if (item?.repository) panel.append(button("Sync from Git", () =>
            save("POST", "/blueprints/" + item.id + "/sync", {}, blueprints, "Sync queued.")));
    }

    async function storage() {
        const data = await read("/storage");
        const visibility = [["private", "Private"], ["public", "Public"]];
        const bucket = data.buckets.find(record => record.id === itemId);
        if (!bucket) {
            panel.replaceChildren(values([["Buckets", data.storage.bucketCount], ["Objects", data.storage.objectCount],
                ["Storage used", `${number.format(data.storage.usedBytes / 1048576)} MiB`]]),
            table(["Bucket", "Visibility", "Objects"], data.buckets.map(item =>
                [link(item.name, href(tab, { id: item.id })), item.visibility, item.objectCount]), "No buckets yet."));
            if (!data.storage.backingConfigured) panel.append(note("The storage provider is unavailable in this environment."));
            if (writable && data.storage.backingConfigured) panel.append(form([
                field("name", "Bucket name", { required: true }), field("visibility", "Visibility", { value: "private", options: visibility }),
            ], "Create bucket", payload => save("POST", "/storage/buckets", payload, storage)));
            return;
        }

        const suffix = "/storage/buckets/" + bucket.id;
        const prefix = query.get("prefix") ?? "";
        const parts = { prefix, ...(query.get("cursor") && { cursor: query.get("cursor") }) };
        const [{ objects, nextCursor }, { keys }] = await Promise.all([read(urlFor(suffix + "/objects", parts)), read(suffix + "/keys")]);
        panel.replaceChildren(link("All buckets", href(tab)), heading(bucket.name),
            form([field("prefix", "Search by prefix", { value: prefix })], "Search",
                ({ prefix }) => location.assign(href(tab, { id: bucket.id, prefix }))),
            table(["Object", "Size", "Visibility", "Actions"], objects.map(object => {
                const actions = createElement("div", null, "flex flex-wrap gap-2");
                if (data.storage.backingConfigured) actions.append(link("Download", "/openstead-api" + path + suffix + "/objects/" + object.id + "/download"));
                if (writable) actions.append(button("Delete", () => {
                    if (confirmed("Type the object key to delete it.", object.key))
                        save("DELETE", suffix + "/objects/" + object.id, { confirm: object.key }, storage);
                }));
                return [object.key, `${number.format(object.size)} bytes`, object.visibility, actions];
            }), "No matching objects."));
        if (nextCursor) panel.append(link("More objects", href(tab, { id: bucket.id, prefix, cursor: nextCursor })));
        panel.append(values([["S3 endpoint", data.storage.s3Endpoint], ["Region", data.storage.region]]),
            table(["Access key", "Scope", "Expires"], keys.map(item => [item.name, item.scope, displayDate(item.expiresAt)]), "No access keys."));
        if (!writable) return;
        panel.append(form([field("visibility", "Bucket visibility", { value: bucket.visibility, options: visibility })],
            "Save", payload => save("PATCH", suffix, payload, storage)));
        if (data.storage.backingConfigured) panel.append(form([
            field("name", "Access key name", { required: true }),
            field("scope", "Scope", { value: "read", options: [["read", "Read"], ["write", "Write"]] }),
        ], "Create access key", payload => void run(async () => {
            const { key } = await post(path + suffix + "/keys", payload);
            await storage();
            panel.prepend(values([["Access key ID", key.accessKeyId], ["Copy the secret now", key.secretAccessKey]]));
        })));
        if (data.storage.backingConfigured) panel.append(form([
            field("file", "File", { type: "file", required: true }),
            field("key", "Object key (optional)"),
        ], "Upload", ({ file, key }) => void run(async () => {
            if (file.size > Math.min(data.storage.availableBytes, data.storage.maxObjectBytes))
                throw new Error("This file exceeds the upload limit or available storage.");
            const objectKey = key.trim() || file.name;
            if (objects.some(object => object.key === objectKey) && !confirm(`Replace ${objectKey}?`)) return;
            const signed = await post(path + suffix + "/signed-url", { key: objectKey, method: "PUT", expiresIn: 900 });
            const target = new URL(safeURL(signed.url));
            if (target.origin !== new URL(data.storage.s3Endpoint).origin || !target.pathname.startsWith("/api/storage/s3/"))
                throw new Error("Openstead returned an invalid upload destination.");
            const response = await fetch(target, { method: "PUT", body: file, credentials: "omit",
                headers: { "Content-Type": file.type || "application/octet-stream" }, signal: AbortSignal.timeout(120000) });
            if (!response.ok) throw new Error(`Upload failed (${response.status}).`);
            await storage();
            status.textContent = "Object uploaded.";
        })));

    }

    async function profile() {
        const { profile: account } = await request("/api/v1/profile");
        panel.replaceChildren(values([["Email address", account.email]]), form([
            field("name", "Name", { value: account.name, required: true }),
            field("timezone", "Time zone", { value: account.preferences.timezone, required: true }),
            field("deployNotifications", "Deployment emails", { value: account.preferences.deployNotifications,
                options: [["all", "All"], ["failure", "Failures"], ["none", "None"]] }),
        ], "Save", ({ name, ...preferences }) => void run(async () => {
            await mutate("PATCH", "/api/v1/profile", { name, preferences });
            await profile();
            status.textContent = "Profile saved.";
        })), link("Account Security", href("account-security")));
    }

    async function accountSecurity() {
        const auth = "/api/auth/browser/v1";
        const [authenticators, sessions, account] = await Promise.all([
            request(auth + "/account/authenticators"), request(auth + "/auth/sessions"), request("/api/v1/profile"),
        ]);
        panel.replaceChildren(heading("Sign-in methods"), table(["Method", "Name"], (authenticators.data ?? []).map(item =>
            [item.type, item.name]), "No additional authenticators configured."), heading("Active sessions"),
        table(["Browser", "Last seen", "Actions"], (sessions.data ?? []).map(item => [
            item.user_agent, displayDate((item.last_seen_at ?? item.created_at) * 1000),
            item.is_current ? "Current session" : button("Revoke", () => {
                if (confirm("Revoke this sign-in session?")) void run(async () => {
                    await mutate("DELETE", auth + "/auth/sessions", { sessions: [item.id] });
                    await accountSecurity();
                    status.textContent = "Session revoked.";
                });
            }),
        ])));
        const passwords = [field("new_password", "New password", { type: "password", required: true })];
        if (account.profile.hasPassword) passwords.unshift(field("current_password", "Current password", { type: "password", required: true }));
        const enrolled = (authenticators.data ?? []).some(item => item.type === "totp");
        const setup = createElement("div", null, "space-y-3");
        const generateCodes = async () => {
            const result = await request(auth + "/account/authenticators/recovery-codes");
            const codes = result.data?.unused_codes ?? [];
            setup.replaceChildren(heading("Recovery codes"), createElement("pre", codes.join("\n"), "whitespace-pre-wrap"),
                button("Hide", () => setup.replaceChildren()));
        };
        function securityAction(action, reauthenticated = false) {
            void run(async () => {
                try {
                    await action();
                } catch (failure) {
                    if (reauthenticated || failure.status !== 401 || !failure.meta?.is_authenticated) throw failure;
                    const method = account.profile.hasPassword ? "password" : "code";
                    setup.replaceChildren(heading("Confirm your identity"), form([
                        field(method, method === "password" ? "Password" : "Verification code",
                            { type: "password", required: true }),
                    ], "Confirm", data => securityAction(async () => {
                        const suffix = method === "password" ? "/auth/reauthenticate" : "/auth/2fa/reauthenticate";
                        await post(auth + suffix, data);
                        setup.replaceChildren();
                        await action();
                    }, true)));
                    if (passkeysSupported() && (authenticators.data ?? []).some(item => item.type === "webauthn")) {
                        setup.append(button("Confirm with a passkey", () => securityAction(async () => {
                            await authenticatePasskey("reauthenticate");
                            setup.replaceChildren();
                            await action();
                        }, true)));
                    }
                }
            });
        }
        panel.append(heading("Two-factor authentication"), note(enrolled ? "Authenticator app enabled." : "Authenticator app is off."), setup);
        if (enrolled) {
            panel.append(button("Show recovery codes", () => securityAction(generateCodes)), button("Disable authenticator app", () => {
                if (confirm("Disable authenticator app sign-in?")) securityAction(async () => {
                    await mutate("DELETE", auth + "/account/authenticators/totp");
                    await accountSecurity();
                });
            }));
        } else {
            panel.append(button("Set up authenticator app", () => securityAction(async () => {
                let result;
                try {
                    result = await request(auth + "/account/authenticators/totp");
                } catch (failure) {
                    if (failure.status !== 404 || !failure.meta?.secret) throw failure;
                    result = failure;
                }
                setup.replaceChildren(values([["Enter this key in your authenticator app", result.meta.secret]]),
                    form([field("code", "Six-digit code", { required: true })], "Enable",
                        data => securityAction(async () => {
                            await post(auth + "/account/authenticators/totp", data);
                            await accountSecurity();
                            status.textContent = "Two-factor authentication enabled.";
                        })), button("Cancel", () => setup.replaceChildren()));
            })));
        }
        if (passkeysSupported()) {
            panel.append(heading("Passkeys"), form([field("name", "Passkey name", { required: true })], "Add passkey",
                ({ name }) => securityAction(async () => {
                    await registerPasskey(name);
                    await accountSecurity();
                    status.textContent = "Passkey added.";
                })));
        }
        panel.append(heading(account.profile.hasPassword ? "Change password" : "Set password"), form(
            passwords, "Update password", data => void run(async () => {
                await post(auth + "/account/password/change", data);
                await accountSecurity();
                status.textContent = "Password updated.";
            })));
    }

    function help() {
        panel.replaceChildren(table(["Documentation", ""], [
            ["Deploy your first application", "/getting-started/first-deploy"],
            ["Services and frameworks", "/services/overview"],
            ["Environment variables", "/deployments/environment-variables"],
            ["Databases and backups", "/databases/connections"],
            ["Domains and networking", "/networking/custom-domains"],
            ["Workspace and team access", "/account/team-members"],
            ["API documentation", "/api/overview"],
        ].map(([title, page]) => [title, link("Read guide", "https://docs.openstead.tech" + page)])));
    }

    async function apiKeys() {
        const endpoint = "/api/v1/account/api-keys";
        const { keys } = await request(endpoint);
        panel.replaceChildren(table(["Name", "Prefix", "Scope", "Expires", "Actions"],
            keys.filter(key => key.workspaceId === workspace.id).map(item => [
                item.name, item.prefix, item.scope, displayDate(item.expiresAt),
                button("Revoke", () => {
                    if (confirm(`Revoke ${item.name}?`)) void run(async () => {
                        await mutate("DELETE", endpoint + "/" + item.id);
                        await apiKeys();
                    });
                }),
            ]), "No API tokens in this workspace."), form([
            field("name", "Token name", { required: true }),
            field("scope", "Scope", { value: "read", options: writable ? [["read", "Read"], ["write", "Write"]] : [["read", "Read"]] }),
            field("expiresDays", "Expires in days", { value: 30, type: "number", required: true }),
        ], "Create token", data => void run(async () => {
            const { token } = await post(endpoint, { ...data, expiresDays: Number(data.expiresDays), workspaceId: workspace.id });
            await apiKeys();
            panel.prepend(values([["Copy the token now", token]]));
        })));
    }

    const sections = new Map(Object.entries({
        settings, billing, "workspace-danger": workspaceDanger, members, activity, usage, analytics: monitoring, security: monitoring, github,
        "env-groups": sharedVariables, notifications, templates, blueprints, storage, profile, "api-keys": apiKeys, "account-security": accountSecurity, help,
        ...Object.fromEntries(Object.keys(integrationKinds).map(key => [key, integrations])),
    }));
    async function load() {
        const section = sections.get(tab);
        if (!section && tab !== "new-team") throw new Error("This workspace page is unavailable.");
        find("heading").textContent = labels[tab];
        document.title = labels[tab] + " | Openstead";
        const placeholder = find("loading");
        if (placeholder) placeholder.hidden = false;
        if (tab === "new-team") {
            await request("/api/workspaces");
            login.hidden = true;
            panel.hidden = false;
            status.textContent = "";
            const form = find("create-team");
            form.onsubmit = event => {
                event.preventDefault();
                void run(async () => {
                    const { workspaceId } = await post("/api/workspaces", Object.fromEntries(new FormData(form)));
                    location.assign(urlFor("/onboarding", { step: "openstead-workspace", tab: "billing", workspace: workspaceId }));
                });
            };
            return;
        }
        const params = { mode: "overview", strict: "1", ...(recordId.test(workspaceId) && { workspace: workspaceId }) };
        overview = await request(urlFor("/api/v1/console", params));
        workspace = overview.workspace;
        if (!workspace) throw new Error("Create or join a workspace to continue.");
        if (overview.accessError && !["profile", "account-security"].includes(tab)) throw new Error(overview.accessError);
        path = "/api/v1/workspaces/" + workspace.id;
        admin = ["owner", "admin"].includes(workspace.role);
        writable = workspace.role !== "viewer";
        const selector = find("select");
        selector.replaceChildren(...overview.workspaces.map(item => new Option(item.name, item.id)));
        selector.value = workspace.id;
        find("picker").hidden = overview.workspaces.length < 2 || !!document.querySelector("[data-openstead-workspace-switcher]");
        find("context").textContent = workspace.name;
        login.hidden = true;
        status.textContent = "";
        await section();
    }

    find("select").addEventListener("change", event => {
        location.assign(href(tab, { workspace: event.target.value }));
    });
    login.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(login));
        login.elements.password.value = "";
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", data);
            await load();
        });
    });
    void run(load);
}

const installed = new WeakSet();
function mount() {
    const page = document.querySelector("[data-openstead-workspace-console]");
    if (page && !installed.has(page)) {
        installed.add(page);
        install(page);
    }
}
mount();
document.addEventListener("livewire:navigated", mount);
