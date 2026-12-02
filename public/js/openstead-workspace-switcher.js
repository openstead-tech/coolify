import { recordId, request } from "./openstead-api.js";

const selector = "[data-openstead-workspace-switcher]";
const installed = new WeakSet();
let workspacesRequest;

function workspaces() {
    workspacesRequest ??= request("/api/workspaces").then(result => result.workspaces).catch(error => {
        workspacesRequest = null;
        throw error;
    });
    return workspacesRequest;
}

const adminTabs = new Set(["billing", "notifications", "webhooks", "observability", "registry", "private-links", "dedicated-ips"]);
const isAdmin = role => role === "owner" || role === "admin";

function workspaceHref(id, role) {
    const path = location.pathname;
    const target = new URL(path === "/projects" || path === "/dashboard/canvas" ? path : "/", location.origin);
    const current = new URLSearchParams(location.search);
    if (path === "/onboarding" && current.get("step") === "openstead-workspace") {
        const tab = current.get("tab") || "settings";
        if (tab !== "new-team") {
            target.pathname = path;
            target.searchParams.set("step", "openstead-workspace");
            target.searchParams.set("tab", adminTabs.has(tab) && !isAdmin(role) ? "settings" : tab);
        }
    }
    target.searchParams.set("workspace", id);
    return target.pathname + target.search;
}

function install(menu) {
    installed.add(menu);
    const trigger = menu.querySelector("summary");
    const label = menu.querySelector("[data-workspace-name]");
    const initial = menu.querySelector("[data-workspace-initial]");
    const feedback = menu.querySelector("[data-workspace-feedback]");
    const options = menu.querySelector("[data-workspace-options]");
    const requested = new URLSearchParams(location.search).get("workspace");
    let loaded = false;

    async function load() {
        feedback.textContent = "Loading workspaces";
        try {
            const entries = (await workspaces()).filter(({ id }) => recordId.test(id));
            if (!menu.isConnected) return;
            const selected = recordId.test(requested) ? entries.find(({ id }) => id === requested) : entries[0];
            document.documentElement.dataset.opensteadWorkspaceRole = selected?.role || "";
            label.textContent = selected?.name || "Workspaces";
            initial.textContent = selected?.name?.trim().charAt(0).toUpperCase() || "O";
            if (selected) trigger.setAttribute("aria-label", `Switch workspace, current workspace ${selected.name}`);
            options.replaceChildren(...entries.map(({ id, name, role }) => {
                const link = document.createElement("a");
                const text = document.createElement("span");
                link.href = id === selected?.id ? location.pathname + location.search : workspaceHref(id, role);
                link.className = "listbox-option min-h-10 w-full";
                text.className = "min-w-0 flex-1 truncate";
                text.textContent = name;
                link.append(text);
                if (id === selected?.id) {
                    link.setAttribute("aria-current", "true");
                    link.classList.add("font-semibold");
                    link.addEventListener("click", event => {
                        event.preventDefault();
                        menu.open = false;
                        trigger.focus();
                    });
                    const check = document.createElement("span");
                    check.textContent = "✓";
                    check.setAttribute("aria-hidden", "true");
                    link.append(check);
                }
                return link;
            }));
            feedback.textContent = entries.length ? "" : "You have no workspaces yet.";
            loaded = true;
        } catch {
            feedback.textContent = "Could not load workspaces. Reopen this menu to retry.";
        }
    }

    menu.addEventListener("toggle", () => {
        if (menu.open && !loaded) void load();
    });
    menu.addEventListener("focusout", event => {
        if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
    menu.addEventListener("keydown", event => {
        if (!menu.open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        menu.open = false;
        trigger.focus();
    });
    void load();
}

function mount() {
    document.querySelectorAll(selector).forEach(menu => {
        if (!installed.has(menu)) install(menu);
    });
}

document.addEventListener("pointerdown", event => {
    document.querySelectorAll(`${selector}[open]`).forEach(menu => {
        if (!menu.contains(event.target)) menu.open = false;
    });
});
document.addEventListener("livewire:navigating", () => {
    delete document.documentElement.dataset.opensteadWorkspaceRole;
    workspacesRequest = null;
});
document.addEventListener("livewire:navigated", mount);
mount();
