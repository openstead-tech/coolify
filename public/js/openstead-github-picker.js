export function githubPicker(root, { request, post, kind, onChange, onSelect, beforeConnect, preferredBranch, returnTo = () => `/onboarding?step=openstead-deploy&resource=${kind}` }) {
    const field = name => root.querySelector(`[data-github-${name}]`);
    const status = field("status");
    const connect = field("connect");
    const account = field("account");
    const repository = field("repository");
    const form = root.closest("form");
    const branch = form.querySelector("[data-github-branch]");
    const filter = field("filter");
    const list = field("list");
    const previous = field("previous");
    const next = field("next");
    const installations = field("installations");
    const installation = field("installation");
    const bind = field("bind");
    const moreBranches = form.querySelector("[data-github-more-branches]");
    let workspace;
    let workspaceRole;
    let canConnect;
    let identity;
    let repositories = [];
    let controller;
    let page = 1;
    let branchPage = null;

    function optionList(select, items, prompt) {
        select.replaceChildren(...(prompt ? [new Option(prompt, "")] : []),
            ...items.map(({ name, value }) => new Option(name, value)));
    }

    function locked(message) {
        status.textContent = message;
        onChange();
    }

    function failure(error) {
        if (error.name !== "AbortError") locked(error.message);
    }

    function begin() {
        controller?.abort();
        controller = new AbortController();
        return controller.signal;
    }

    function query(resource, params, signal) {
        return request(`${endpoint()}${resource}${params ? "?" + new URLSearchParams(params) : ""}`, { signal });
    }

    function endpoint() {
        return `/api/v1/workspaces/${encodeURIComponent(workspace)}/github`;
    }

    function renderRepositories() {
        const search = filter.value.trim().toLowerCase();
        list.replaceChildren();
        for (const repo of repositories.filter(repo => repo.fullName.toLowerCase().includes(search))) {
            const row = document.createElement("li");
            row.className = "flex flex-wrap items-center justify-between gap-2 p-3";
            const label = document.createElement("span");
            label.className = "min-w-0 break-all text-sm";
            label.textContent = `${repo.fullName} · ${repo.private ? "Private" : "Public"}`;
            const button = document.createElement("button");
            button.type = "button";
            button.className = "button";
            button.textContent = "Import";
            button.setAttribute("aria-label", `Import ${repo.fullName}`);
            button.addEventListener("click", async () => {
                repository.value = String(repo.id);
                onSelect();
                try {
                    await loadBranches();
                } catch (error) {
                    failure(error);
                }
            });
            row.append(label, button);
            list.append(row);
        }
        field("empty").hidden = !repositories.length || !!list.children.length;
    }

    filter.addEventListener("input", renderRepositories);

    async function loadRepositories() {
        const signal = begin();
        repositories = [];
        filter.value = "";
        renderRepositories();
        optionList(repository, [], "Select a repository");
        branch.replaceChildren();
        moreBranches.hidden = true;
        field("pagination").hidden = true;
        locked("Loading repositories…");
        const result = await query("/repositories", { connection: account.value, page }, signal);
        if (signal.aborted) return;
        repositories = result.repositories.filter(({ archived }) => !archived);
        optionList(repository, repositories.map(repo => ({
            value: String(repo.id),
            name: `${repo.fullName} · ${repo.private ? "Private" : "Public"}`,
        })), "Select a repository");
        renderRepositories();
        field("pagination").hidden = page === 1 && !result.nextPage;
        previous.disabled = page === 1;
        next.disabled = !result.nextPage;
        locked(repositories.length ? "" : "There are no active repositories on this page.");
    }

    function selectedRepository() {
        return repositories.find(({ id }) => String(id) === repository.value);
    }

    async function loadBranches(append = false) {
        const signal = begin();
        const repo = selectedRepository();
        if (!append) {
            const initial = repo && (preferredBranch?.() || repo.defaultBranch);
            branch.replaceChildren(...(initial ? [new Option(initial, initial)] : []));
            moreBranches.hidden = true;
        }
        locked(repo ? "Loading branches…" : "");
        if (!repo) return;
        const result = await query("/branches", {
            connection: account.value, repository: repo.url, page: append ? branchPage : 1,
        }, signal);
        if (signal.aborted) return;
        const existing = new Set([...branch.options].map(option => option.value));
        for (const { name } of result.branches) {
            if (!existing.has(name)) branch.add(new Option(name, name));
        }
        if (!append) branch.value = preferredBranch?.() || repo.defaultBranch;
        branchPage = result.nextPage;
        moreBranches.hidden = !branchPage;
        locked(branch.options.length ? "" : "No branches found. Initialize the repository before deploying.");
    }

    connect.addEventListener("click", async () => {
        connect.disabled = true;
        try {
            const { url } = await post(endpoint() + (identity ? "/install" : "/connect"), {
                returnTo: returnTo(),
            });
            const redirect = new URL(url);
            if (redirect.origin !== "https://github.com" || redirect.username || redirect.password ||
                !(/^\/apps\/[a-zA-Z0-9-]+\/installations\/new$/.test(redirect.pathname) ||
                    redirect.pathname === "/login/oauth/authorize")) {
                throw new Error("Openstead returned an invalid GitHub authorization link.");
            }
            beforeConnect(workspace);
            location.assign(redirect.href);
        } catch (error) {
            failure(error);
            connect.disabled = false;
        }
    });

    bind.addEventListener("click", async () => {
        if (!installation.value) return;
        const selectedWorkspace = workspace;
        const selectedRole = workspaceRole;
        bind.disabled = true;
        try {
            await post(endpoint() + "/bind", { installationId: installation.value });
            if (workspace === selectedWorkspace) {
                workspace = null;
                await picker.load(selectedWorkspace, selectedRole);
            }
        } catch (error) {
            failure(error);
        } finally {
            bind.disabled = false;
        }
    });

    account.addEventListener("change", () => {
        page = 1;
        void loadRepositories().catch(failure);
    });
    repository.addEventListener("change", () => { void loadBranches().catch(failure); });
    branch.addEventListener("change", onChange);
    previous.addEventListener("click", () => {
        if (page <= 1) return;
        page -= 1;
        void loadRepositories().catch(failure);
    });
    next.addEventListener("click", () => {
        page += 1;
        void loadRepositories().catch(failure);
    });
    moreBranches.addEventListener("click", () => { void loadBranches(true).catch(failure); });

    const picker = {
        get selection() { return selectedRepository(); },
        get source() {
            const selected = selectedRepository();
            return selected && branch.value ? { repository: selected.url, branch: branch.value } : null;
        },
        get connectionId() { return account.value; },
        async load(selectedWorkspace, role) {
            if (workspace === selectedWorkspace) return;
            workspace = selectedWorkspace;
            workspaceRole = role;
            canConnect = role === "admin" || role === "owner";
            const signal = begin();
            page = 1;
            connect.hidden = true;
            installations.hidden = true;
            repository.replaceChildren();
            branch.replaceChildren();
            field("repositories").hidden = true;
            locked("Loading GitHub connections…");
            try {
                const data = await query("", null, signal);
                if (signal.aborted) return;
                identity = data.identity;
                const active = data.connections.filter(item => !item.suspended);
                connect.hidden = !data.available || !canConnect;
                connect.textContent = active.length ? "Add GitHub account or repositories" : "Connect GitHub";
                if (!data.available) {
                    locked("GitHub App access is unavailable here. You can still import a public Git URL.");
                } else if (active.length) {
                    optionList(account, active.map(({ id, account: name }) => ({ name, value: id })));
                    field("account-field").hidden = active.length === 1;
                    field("repositories").hidden = false;
                    await loadRepositories();
                } else {
                    locked(canConnect ? "Connect GitHub and select which repositories Openstead may access."
                        : "Ask a workspace admin to connect the Openstead GitHub App.");
                }
                if (data.available && identity && canConnect && workspace === selectedWorkspace) {
                    const available = await query("/installations");
                    if (workspace !== selectedWorkspace) return;
                    const unbound = available.installations.filter(item =>
                        !active.some(connection => String(connection.installationId) === String(item.id)));
                    optionList(installation, unbound.map(({ id, account: name }) => ({ name, value: id })));
                    installations.hidden = !unbound.length;
                    if (unbound.length && !active.length) locked("Choose the GitHub installation to connect to this workspace.");
                    connect.textContent = "Manage GitHub App installation";
                }
            } catch (error) {
                if (!signal.aborted) workspace = null;
                failure(error);
            }
        },
    };
    return picker;
}
