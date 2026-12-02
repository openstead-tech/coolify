import { mutate, post } from "./openstead-api.js";
import { modal } from "./openstead-account-settings.js";
import { button, createElement as el, field, link, table, urlFor } from "./openstead-ui.js";

const channels = [
    ["hosted", "Hosted email", "Deliver operational alerts through Openstead’s email service."],
    ["notification-smtp", "SMTP", "Send email through a secure SMTP account you manage."],
    ["notification-resend", "Resend", "Send email through your own Resend account."],
    ["discord", "Discord", "Send alerts to a Discord channel."],
    ["telegram", "Telegram", "Send alerts to a Telegram chat or channel through a bot."],
    ["slack", "Slack", "Send alerts to a Slack channel."],
    ["mattermost", "Mattermost", "Send alerts to a Mattermost channel."],
    ["pushover", "Pushover", "Send push alerts to a Pushover user or group."],
    ["webhook", "Webhook", "Send signed JSON events to an HTTPS endpoint."],
];

const note = text => el("p", text, "text-sm text-neutral-600 dark:text-fg-dim");
const date = value => value ? new Date(value).toLocaleString() : "—";
const statuses = { active: "Enabled", retrying: "Retrying", failed: "Delivery failed", disabled: "Disabled", configured: "Needs setup" };
const enabledStatuses = ["active", "retrying", "failed"];

function checkbox(name, text, checked, value = "true") {
    const label = el("label", null, "flex min-h-10 items-center gap-2 text-sm");
    const input = el("input");
    input.type = "checkbox";
    input.name = name;
    input.value = value;
    input.checked = checked;
    label.append(input, el("span", text));
    return label;
}

function eventGroups(groups, selected) {
    const area = el("fieldset", null, "space-y-2");
    area.append(el("legend", "Notification events", "mb-2 text-sm font-semibold"));
    for (const group of groups) {
        const details = el("details", null, "rounded-lg border border-neutral-200 px-3 dark:border-white/10");
        const summary = el("summary", null, "cursor-pointer py-2.5 text-sm font-medium");
        const checked = el("span", null, "ml-2 text-xs font-normal text-neutral-500 dark:text-fg-dim");
        const events = el("div", null, "pb-2");
        for (const event of group.events) events.append(checkbox("events", event.name, selected.includes(event.id), event.id));
        const update = () => { checked.textContent = `${events.querySelectorAll("input:checked").length} selected`; };
        update();
        events.addEventListener("change", update);
        summary.append(group.name, checked);
        details.append(summary, events);
        area.append(details);
    }
    return area;
}

function settingsFields(kind, record) {
    const configuration = record?.configuration || {};
    function input(name, text, type = "text", credential = false) {
        const control = field(name, text, { type, value: configuration[name], required: !credential || !record });
        if (record && credential) control.lastElementChild.placeholder = "Leave blank to keep the current value";
        return control;
    }
    const verifiedEmail = () => [input("sender", "Sender email address", "email"), input("recipient", "Verified workspace recipient", "email")];
    switch (kind) {
        case "notification-smtp":
            return [
                input("hostname", "SMTP host"), field("port", "Secure port", { value: configuration.port || "587",
                    options: [["587", "587 · STARTTLS"], ["465", "465 · TLS"]] }),
                input("username", "Username"), input("password", "Password", "password", true), ...verifiedEmail(),
            ];
        case "notification-resend":
            return [input("token", "Resend API key", "password", true), ...verifiedEmail()];
        case "telegram":
            return [input("token", "Bot token", "password", true), input("destination", "Chat ID or channel username")];
        case "pushover":
            return [input("token", "Application API token", "password", true), input("secret", "User or group key", "password", true)];
        default: {
            const credentials = [input("endpoint", "Webhook URL", "password", true)];
            if (kind === "webhook") credentials.push(field("secret", "Signing secret", { type: "password" }));
            return credentials;
        }
    }
}

function card(title, description) {
    const section = el("section", null, "space-y-4 rounded-xl border border-neutral-200 bg-white p-4 dark:border-white/10 dark:bg-panel sm:p-5");
    const header = el("header", null, "space-y-1");
    header.append(el("h2", title, "text-base! font-semibold!"), note(description));
    section.append(header);
    return section;
}

function showSigningSecret(secret) {
    const box = modal("Copy your webhook signing secret", "Openstead shows the generated secret once. Save it in your webhook receiver.");
    const value = field("signing-secret", "Signing secret", { value: secret });
    value.lastElementChild.readOnly = true;
    value.lastElementChild.addEventListener("focus", () => value.lastElementChild.select());
    const copy = button("Copy signing secret", async () => {
        try {
            await navigator.clipboard.writeText(secret);
            copy.textContent = "Copied";
        } catch {
            value.lastElementChild.focus();
        }
    });
    box.body.append(value, copy);
}

export async function renderNotifications({ panel, status, workspace, admin, query, path, read, run, refresh }) {
    if (!admin) {
        panel.replaceChildren(card("Notification settings", "Workspace owners and administrators can configure notification channels."));
        return;
    }
    const [data, { integrations }] = await Promise.all([read("/notifications"), read("/integrations")]);
    const kind = channels.some(([value]) => value === query.get("channel")) ? query.get("channel") : "hosted";
    const [, label, description] = channels.find(([value]) => value === kind);
    const records = integrations.filter(item => item.kind === kind);
    const record = query.get("id") === "new" ? null : records.find(item => item.id === query.get("id")) ?? records[0];
    const configuration = kind === "hosted" ? data.hostedEmail : record?.configuration;
    const enabled = kind === "hosted" ? configuration?.enabled ?? true : record ? enabledStatuses.includes(record.status) : true;
    const integrationsPath = path + "/integrations";
    const channelHref = (channel, id) => urlFor("/onboarding", {
        step: "openstead-workspace", tab: "notifications", workspace: workspace.id, channel, ...(id && { id }),
    });
    const navigation = el("nav", null, "flex flex-wrap gap-2");
    navigation.setAttribute("aria-label", "Notification channels");
    for (const [id, name] of channels) {
        const item = link(name, channelHref(id));
        if (id === kind) {
            item.setAttribute("aria-current", "page");
            item.classList.add("button-highlighted");
        }
        navigation.append(item);
    }
    const settings = card(label, description);
    if (kind === "hosted") {
        settings.append(note(`Delivery provider: ${data.provider}. Account security and billing emails are managed separately.`),
            note("Personal deployment email preferences still apply to hosted email."));
    } else {
        if (record?.detail) settings.append(note(record.detail));
        if (records.length) {
            const picker = field("channel-record", "Destination", { value: record?.id ?? "new",
                options: [...records.map(item => [item.id, `${item.name} · ${statuses[item.status] || item.status}`]), ["new", "Add destination"]] });
            picker.lastElementChild.addEventListener("change", event => location.assign(channelHref(kind, event.target.value)));
            settings.append(picker);
        }
    }
    const editor = el("form", null, "space-y-4");
    if (kind !== "hosted") {
        const fields = el("div", null, "grid gap-3 md:grid-cols-2");
        fields.append(field("name", "Destination name", { value: record?.name, required: true }), ...settingsFields(kind, record));
        editor.append(fields, checkbox("previewEvents", "Include preview deployment events", configuration?.previewEvents ?? false));
    }
    if (kind === "hosted") editor.append(checkbox("includeCommitDetails", "Include commit details in deployment emails", configuration?.includeCommitDetails ?? true));
    editor.append(checkbox("enabled", "Enable this channel", enabled),
        eventGroups(data.eventGroups, configuration?.events ?? data.defaultEvents));
    editor.append(button("Save channel", null, { submit: true, primary: true }));
    editor.addEventListener("submit", event => {
        event.preventDefault();
        const entered = new FormData(editor);
        const events = entered.getAll("events");
        const enabled = entered.has("enabled");
        void run(async () => {
            if (kind === "hosted") {
                await mutate("PATCH", path + "/notifications", { enabled, events, includeCommitDetails: entered.has("includeCommitDetails") });
            } else {
                const { name, ...settings } = Object.fromEntries(entered);
                for (const key of ["endpoint", "token", "secret", "password"]) if (!settings[key]) delete settings[key];
                if ("port" in settings) settings.port = Number(settings.port);
                const result = await mutate(record ? "PATCH" : "POST", integrationsPath + (record ? "/" + record.id : ""),
                    { name, kind, configuration: { ...settings, enabled, events, previewEvents: entered.has("previewEvents"), notificationChannel: true } });
                const id = result.integration.id;
                history.replaceState(history.state, "", channelHref(kind, id));
                query.set("id", id);
                if (result.signingSecret) showSigningSecret(result.signingSecret);
            }
            await refresh();
            status.textContent = "Notification settings saved.";
        });
    });
    settings.append(editor);
    panel.replaceChildren(navigation, settings);

    function queueTest() {
        const box = modal("Send a test notification", kind === "hosted"
            ? "Enter a verified email address belonging to a workspace member."
            : "Check the configured destination for this test message.");
        const test = el("form", null, "mt-3 space-y-3");
        if (kind === "hosted") test.append(field("recipient", "Recipient", { type: "email", required: true }));
        test.append(button("Send test", null, { submit: true, primary: true }));
        test.addEventListener("submit", event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(test));
            void box.act(async () => {
                const endpoint = kind === "hosted" ? path + "/notifications/test" : integrationsPath + "/" + record.id + "/test";
                await post(endpoint, values);
                box.close();
                await refresh();
                status.textContent = "Test notification queued.";
            });
        });
        box.body.append(test);
    }
    const actions = el("div", null, "flex flex-wrap gap-2");
    if (kind === "hosted" || (record && enabled)) actions.append(button("Send a test", queueTest));
    if (record) actions.append(button("Remove destination", () => {
        const box = modal("Remove notification destination?", "Removing this destination cancels its queued deliveries.");
        box.body.append(button("Remove destination", () => void box.act(async () => {
            await mutate("DELETE", integrationsPath + "/" + record.id, { confirm: record.name });
            box.close();
            history.replaceState(history.state, "", channelHref(kind, "new"));
            query.set("id", "new");
            await refresh();
            status.textContent = "Destination removed.";
        }), { danger: true }));
    }, { danger: true }));
    if (actions.children.length) settings.append(actions);
    if (kind === "hosted") {
        const historyCard = card("Email delivery history", "Hosted messages include account and billing notices for this workspace.");
        historyCard.append(table(["Subject", "Recipient", "Status", "Time", "Actions"], data.items.map(item => [
            item.subject, item.recipient, item.status, date(item.createdAt),
            item.status === "failed" ? button("Retry", () => void run(async () => {
                await post(path + "/notifications/" + item.id + "/retry", {});
                await refresh();
                status.textContent = "Retry queued.";
            })) : "—",
        ]), "No hosted email deliveries yet."));
        panel.append(historyCard);
    } else if (record) {
        const { deliveries } = await read("/integrations/" + record.id + "/deliveries");
        const historyCard = card("Delivery history", "Check delivery status and retry failed messages.");
        historyCard.append(table(["Event", "Status", "Attempts", "Time", "Actions"], deliveries.map(item => [
            item.event, item.detail ? `${item.status} · ${item.detail}` : item.status, String(item.attempts), date(item.createdAt),
            item.status === "failed" && enabled ? button("Retry", () => void run(async () => {
                await post(integrationsPath + "/" + record.id + "/retry", { deliveryId: item.id });
                await refresh();
                status.textContent = "Retry queued.";
            })) : "—",
        ]), "No deliveries yet."));
        panel.append(historyCard);
    }
}
