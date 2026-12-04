import { button, createElement, notify } from "./openstead-ui.js";

const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const stamp = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const sourceLabels = { build: "Build", runtime: "Runtime", system: "Platform" };
const levelColors = { error: "text-red-300", warning: "text-amber-300", warn: "text-amber-300" };

export function logConsole(label, { follow = false, refresh } = {}) {
    const section = createElement("section", null, "min-w-0 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-white/10 dark:bg-panel");
    const toolbar = createElement("header", null, "flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 p-3 dark:border-white/10");
    const heading = createElement("h3", label, "text-sm font-semibold");
    const actions = createElement("div", null, "flex flex-wrap items-center gap-1.5");
    const count = createElement("span", "", "px-1 text-xs text-neutral-500");
    const scroll = createElement("div", null, "max-h-[34rem] min-h-44 overflow-auto bg-[#171a1e] p-2 text-[#edf0f3] font-mono text-xs leading-6");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", label);
    const rows = createElement("ol", null, "m-0 list-none p-0");
    const empty = createElement("p", "Loading logs…", "p-3 text-sm text-neutral-300");
    scroll.append(empty, rows);
    let entries = [];
    const tail = button(follow ? "Following" : "Follow", () => {
        follow = !follow;
        tail.textContent = follow ? "Following" : "Follow";
        tail.setAttribute("aria-pressed", String(follow));
        if (follow) scroll.scrollTop = scroll.scrollHeight;
    });
    tail.setAttribute("aria-pressed", String(follow));
    const copy = button("Copy logs", async () => {
        try {
            await navigator.clipboard.writeText(entries.map(item =>
                `${item.timestamp} [${item.source}/${item.level}] ${item.message}`).join("\n"));
            notify("Logs copied.");
        } catch {
            notify("Could not copy logs. You can select the log text and copy it.", "danger");
        }
    });
    actions.append(count, tail, copy);
    if (refresh) actions.append(button("Refresh", refresh));
    toolbar.append(heading, actions);
    section.append(toolbar, scroll);

    return {
        element: section,
        update(items, message = "No matching log lines.") {
            entries = items;
            count.textContent = items.length ? `${items.length} shown` : "";
            copy.disabled = !items.length;
            empty.hidden = !!items.length;
            empty.textContent = message;
            rows.replaceChildren(...items.map(item => {
                const row = createElement("li", null, "grid grid-cols-[auto_1fr] gap-x-2 rounded px-2 hover:bg-white/5 sm:grid-cols-[auto_5rem_minmax(0,1fr)]");
                const timestamp = new Date(item.timestamp);
                const clock = createElement("time", time.format(timestamp), "text-neutral-400 tabular-nums");
                clock.dateTime = item.timestamp;
                clock.title = stamp.format(timestamp);
                const source = createElement("span", sourceLabels[item.source] ?? item.source, "text-neutral-300");
                const message = createElement("span", item.message, "col-span-2 min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] sm:col-span-1 " + (levelColors[item.level] ?? ""));
                row.append(clock, source, message);
                return row;
            }));
            if (follow) scroll.scrollTop = scroll.scrollHeight;
        },
    };
}
