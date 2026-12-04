import { button, createElement, link, notify } from "./openstead-ui.js";

const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit", minute: "2-digit", second: "2-digit", fractionalSecondDigits: 3, hourCycle: "h23",
});
const stamp = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const sourceLabels = { build: "Build", runtime: "Runtime", system: "Platform" };
const dockerTimestamp = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z) (.*)$/s;

function logPresentation(item) {
    const raw = item.source === "runtime" ? dockerTimestamp.exec(item.message) : null;
    const timestamp = new Date(raw?.[1] || item.timestamp);
    const message = raw?.[2] || item.message;
    const level = ["error", "fatal", "critical"].includes(item.level) ? "error"
        : ["warn", "warning"].includes(item.level) ? "warning" : item.level;
    return { timestamp, message, level };
}

function tool(text, callback) {
    const control = button(text, callback);
    control.classList.add("openstead-log-tool");
    return control;
}

export function logConsole(label, { inspect = false, follow = false, refresh, liveChanged, older,
    releaseLink, filters, find = false } = {}) {
    const section = createElement("section", null, "openstead-log-console");
    if (!inspect) section.classList.add("openstead-log-output");
    const toolbar = createElement("header", null, "openstead-log-toolbar");
    const heading = createElement("h3", label, "openstead-log-title");
    const actions = createElement("div", null, "openstead-log-actions");
    const scroll = createElement("div", null, "openstead-log-scroll");
    const columns = createElement("div", null, "openstead-log-columns");
    columns.setAttribute("aria-hidden", "true");
    for (const name of inspect ? ["Time", "Level", "Message"] : ["Time", "Output"])
        columns.append(createElement("span", name));
    const rows = createElement("ol", null, "openstead-log-rows");
    const empty = createElement("p", "Loading logs…", "openstead-log-empty");
    const body = createElement("div", null, "openstead-log-body");
    const inspector = createElement("aside", null, "openstead-log-inspector");
    inspector.hidden = true;
    inspector.setAttribute("aria-label", "Log details");
    scroll.tabIndex = 0;
    scroll.setAttribute("aria-label", label);
    scroll.setAttribute("role", "region");
    scroll.append(columns, empty, rows);
    body.append(scroll, inspector);
    let entries = [];
    let selected;
    let canLoadOlder = false;
    let reason = "Loading logs…";
    let search;
    const copy = tool("Copy", async () => {
        const lines = visibleEntries().map(item => {
            const { timestamp, message, level } = logPresentation(item);
            return `${timestamp.toISOString()} [${item.source}/${level}] ${message}`;
        });
        try {
            await navigator.clipboard.writeText(lines.join("\n"));
            notify("Logs copied.");
        } catch {
            notify("Could not copy logs. Select the text to copy it.", "danger");
        }
    });
    copy.setAttribute("aria-label", "Copy visible logs");
    copy.disabled = true;
    const trail = tool(liveChanged ? "Live" : "Follow", () => {
        setFollowing(!follow);
        liveChanged?.(follow);
    });
    trail.classList.add("openstead-log-live");
    const history = older && tool("Load older", older);
    if (history) history.hidden = true;

    function setFollowing(active) {
        follow = active;
        trail.setAttribute("aria-pressed", String(active));
        trail.title = liveChanged ? (active ? "Pause live updates" : "Resume live updates")
            : (active ? "Stop following the latest output" : "Follow the latest output");
        if (active) scroll.scrollTop = scroll.scrollHeight;
    }

    function visibleEntries() {
        const query = search?.value.trim().toLowerCase();
        return query ? entries.filter(item => item.message.toLowerCase().includes(query)) : entries;
    }

    function showDetails(item, trigger) {
        if (!item) {
            selected = undefined;
            inspector.hidden = true;
            inspector.replaceChildren();
            return;
        }
        selected = item.id;
        const { timestamp, message, level } = logPresentation(item);
        const heading = createElement("div", null, "openstead-log-inspector-heading");
        heading.append(createElement("h4", "Log details"), tool("Close", () => {
            showDetails();
            render();
            rows.querySelector(`[data-log-id="${item.id}"]`)?.focus();
        }));
        const metadata = createElement("dl", null, "openstead-log-metadata");
        for (const [name, value] of [["Time", stamp.format(timestamp)], ["Level", level],
            ["Source", sourceLabels[item.source] || item.source]]) {
            metadata.append(createElement("dt", name), createElement("dd", value));
        }
        inspector.replaceChildren(heading, metadata, createElement("pre", message, "openstead-log-full-message"));
        if (item.deploymentId && releaseLink) inspector.append(link("View deployment", releaseLink(item.deploymentId)));
        inspector.hidden = false;
        rows.querySelector('[aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
        trigger.setAttribute("aria-expanded", "true");
    }

    function render() {
        const items = visibleEntries();
        if (selected && !items.some(item => item.id === selected)) showDetails();
        empty.hidden = !!items.length;
        empty.textContent = search?.value && entries.length ? "No lines match your search." : reason;
        copy.disabled = !items.length;
        if (history) history.hidden = !canLoadOlder;
        const fragment = document.createDocumentFragment();
        for (const item of items) {
            const { timestamp, message, level } = logPresentation(item);
            const row = createElement("li");
            const content = createElement(inspect ? "button" : "div", null, "openstead-log-row");
            content.dataset.level = level;
            if (inspect) {
                content.type = "button";
                content.dataset.logId = item.id;
                content.setAttribute("aria-expanded", String(selected === item.id));
                content.addEventListener("click", () => showDetails(item, content));
            }
            const clock = createElement("time", time.format(timestamp), "openstead-log-time");
            clock.dateTime = timestamp.toISOString();
            clock.title = stamp.format(timestamp);
            const output = createElement("span", null, "openstead-log-message");
            if (inspect) content.append(clock, createElement("span", level, "openstead-log-tag"), output);
            else {
                content.append(clock, output);
                if (item.source === "system" || item.source === "runtime") {
                    output.append(createElement("span", sourceLabels[item.source], "openstead-output-source"));
                }
            }
            output.append(document.createTextNode(message));
            row.append(content);
            fragment.append(row);
        }
        const focused = document.activeElement?.dataset.logId;
        rows.replaceChildren(fragment);
        if (focused) rows.querySelector(`[data-log-id="${focused}"]`)?.focus({ preventScroll: true });
        if (follow) scroll.scrollTop = scroll.scrollHeight;
    }

    if (find) {
        search = createElement("input", null, "openstead-log-search");
        search.type = "search";
        search.placeholder = "Find in loaded output";
        search.setAttribute("aria-label", "Find in loaded output");
        search.addEventListener("input", render);
    }
    actions.append(trail, copy);
    if (history) actions.append(history);
    if (refresh) actions.append(tool("Refresh", refresh));
    toolbar.append(heading, ...(search ? [search] : []), actions);
    section.append(toolbar, ...(filters ? [filters] : []), body);
    setFollowing(follow);

    return {
        element: section,
        update(items, { empty: emptyMessage = "No matching log lines.", hasOlder = false, prepend = false } = {}) {
            const bottom = scroll.scrollHeight - scroll.scrollTop;
            entries = items;
            reason = emptyMessage;
            canLoadOlder = hasOlder;
            render();
            if (prepend) scroll.scrollTop = Math.max(0, scroll.scrollHeight - bottom);
        },
    };
}
