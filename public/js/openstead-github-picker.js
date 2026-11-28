export function githubPicker(root, { request, post, kind, onChange }) {
    const field = name => root.querySelector(`[data-github-${name}]`);
    const status = field("status");
    const connect = field("connect");
    const account = field("account");
    const repository = field("repository");
    const branch = field("branch");
    const previous = field("previous");
    const next = field("next");
    const moreBranches = field("more-branches");
    let workspace;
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

    async function loadRepositories() {
        const signal = begin();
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
            branch.replaceChildren();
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
        if (!append && [...branch.options].some(option => option.value === repo.defaultBranch))
            branch.value = repo.defaultBranch;
        branchPage = result.nextPage;
        moreBranches.hidden = !branchPage;
        locked(branch.options.length ? "" : "No branches found. Initialize the repository before deploying.");
    }

    connect.addEventListener("click", async () => {
        connect.disabled = true;
        try {
            const { url } = await post(endpoint() + (identity ? "/install" : "/connect"), {
                returnTo: `/onboarding?step=openstead-deploy&resource=${kind}`,
            });
            const redirect = new URL(url);
            if (redirect.origin !== "https://github.com" || redirect.username || redirect.password ||
                !(/^\/apps\/[a-zA-Z0-9-]+\/installations\/new$/.test(redirect.pathname) ||
                    redirect.pathname === "/login/oauth/authorize")) {
                throw new Error("Openstead returned an invalid GitHub authorization link.");
            }
            location.assign(redirect.href);
        } catch (error) {
            failure(error);
            connect.disabled = false;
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

    return {
        get source() {
            const selected = selectedRepository();
            return selected && branch.value ? { repository: selected.url, branch: branch.value } : null;
        },
        async load(selectedWorkspace, role) {
            if (workspace === selectedWorkspace) return;
            workspace = selectedWorkspace;
            canConnect = role === "admin" || role === "owner";
            const signal = begin();
            page = 1;
            connect.hidden = true;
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
                    field("repositories").hidden = false;
                    await loadRepositories();
                } else {
                    locked(canConnect ? "Connect GitHub and select which repositories Openstead may access."
                        : "Ask a workspace admin to connect the Openstead GitHub App.");
                }
            } catch (error) {
                if (!signal.aborted) workspace = null;
                failure(error);
            }
        },
    };
}
