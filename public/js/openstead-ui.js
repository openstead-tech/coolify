export const createElement = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
};

export function notify(message, type = "success") {
    if (!message) return;
    if (window.toast) window.toast(message, { type });
    else document.addEventListener("alpine:initialized", () => window.toast?.(message, { type }), { once: true });
}

export function urlFor(path, params) {
    return path + "?" + new URLSearchParams(params);
}

export function newResourceURL({ workspace, project, environment, resource, source } = {}) {
    const path = resource ? "/new/" + encodeURIComponent(resource) : "/new";
    const options = new URLSearchParams();
    if (environment && environment !== "unassigned") options.set("environment", environment);
    else if (project) options.set("project", project);
    else if (workspace) options.set("workspace", workspace);
    if (source) options.set("source", source);
    return options.size ? path + "?" + options : path;
}

export function servicePageURL(service, params = {}) {
    const path = "/services/" + encodeURIComponent(service);
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
    return query.size ? path + "?" + query : path;
}

export function link(text, href) {
    const node = createElement("a", text, "button");
    node.href = href;
    return node;
}

export function button(text, callback, options = {}) {
    const node = createElement("button", text, options.primary ? "button button-highlighted" : "button");
    node.type = options.submit ? "submit" : "button";
    if (callback) node.addEventListener("click", callback);
    return node;
}

export function field(name, label, { value = "", type = "text", options, required = false } = {}) {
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

export function form(fields, label, submit) {
    const node = createElement("form", null, "space-y-3");
    node.append(...fields, button(label, null, { primary: true, submit: true }));
    node.addEventListener("submit", event => {
        event.preventDefault();
        submit(Object.fromEntries(new FormData(node)));
    });
    return node;
}

export function table(headers, rows, empty = "No records yet.") {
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

export function values(entries) {
    const list = createElement("dl", null, "grid gap-3 sm:grid-cols-2 lg:grid-cols-3");
    for (const [title, value] of entries) {
        const item = createElement("div", null, "min-w-0 rounded-lg border border-neutral-200 p-3 dark:border-white/10");
        item.append(createElement("dt", title, "text-sm text-neutral-500"), createElement("dd", value ?? "—", "break-all font-semibold"));
        list.append(item);
    }
    return list;
}

export function safeURL(value) {
    try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
    } catch {
        return "";
    }
}
