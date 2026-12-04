import { mutate, post, request } from "./openstead-api.js";

export function mountAgentSetup(root, workspace, reload) {
    const mcp = root.querySelector("[data-agent-mcp]");
    const byok = root.querySelector("[data-agent-byok]");
    const endpoint = "/api/v1/agent/provider";
    const url = new URL("/mcp", location.origin).href;
    const header = variable => ({ Authorization: "Bearer " + variable });
    const server = headers => ({ mcpServers: { openstead: { url, headers } } });
    const clients = {
        guide: [
            "Paste this prompt into your coding agent to configure Openstead.",
            "Connect to Openstead MCP using Streamable HTTP at " + url + ".\n"
            + "Use Authorization: Bearer with the token from OPENSTEAD_MCP_TOKEN. "
            + "Reference the environment variable in your local MCP config. Keep the token private.\n"
            + "Verify the connection by listing my Openstead projects with list_projects.",
        ],
        claude: [
            "Add this to your .mcp.json. Make OPENSTEAD_MCP_TOKEN available before starting Claude Code.",
            JSON.stringify({ mcpServers: { openstead: { type: "http", url,
                headers: header("${OPENSTEAD_MCP_TOKEN}") } } }, null, 2),
        ],
        cursor: [
            "Add this to ~/.cursor/mcp.json. Make OPENSTEAD_MCP_TOKEN available to Cursor.",
            JSON.stringify(server(header("${env:OPENSTEAD_MCP_TOKEN}")), null, 2),
        ],
        codex: [
            "Add this to ~/.codex/config.toml. Make OPENSTEAD_MCP_TOKEN available before starting Codex.",
            '[mcp_servers.openstead]\nurl = "' + url + '"\nbearer_token_env_var = "OPENSTEAD_MCP_TOKEN"',
        ],
    };

    const code = mcp.querySelector("[data-agent-mcp-code]");
    const mcpStatus = mcp.querySelector("[data-agent-mcp-status]");
    const token = mcp.querySelector("[data-agent-mcp-token]");
    const secret = mcp.querySelector("[data-agent-mcp-secret]");
    const create = mcp.querySelector("[data-agent-mcp-create]");
    const tokens = mcp.querySelector("[data-agent-mcp-tokens]");
    const workspaceLabel = mcp.querySelector("[data-agent-mcp-workspace]");
    let creating = false;

    function renderGuide() {
        const [instructions, snippet] = clients[mcp.querySelector("input:checked").value];
        mcp.querySelector("[data-agent-mcp-instructions]").textContent = instructions;
        code.textContent = snippet;
        mcpStatus.textContent = "";
    }

    async function copy(value, status, message) {
        try {
            await navigator.clipboard.writeText(value);
            status.textContent = message;
        } catch {
            status.textContent = "Select and copy the text manually.";
        }
    }

    root.querySelector("[data-agent-open-mcp]").addEventListener("click", () => {
        renderGuide();
        create.disabled = !workspace.value;
        workspaceLabel.textContent = workspace.value ? "Workspace · " + workspace.selectedOptions[0].text : "";
        const query = new URLSearchParams({ step: "openstead-workspace", tab: "api-keys" });
        if (workspace.value) query.set("workspace", workspace.value);
        tokens.href = "/onboarding?" + query;
        if (!workspace.value) mcpStatus.textContent = "Choose a workspace in Apps to create a token.";
        mcp.showModal();
    });
    mcp.addEventListener("change", renderGuide);
    mcp.addEventListener("cancel", event => {
        if (creating) event.preventDefault();
    });
    mcp.addEventListener("close", () => {
        secret.hidden = true;
        token.textContent = "";
    });
    mcp.querySelector("[data-agent-mcp-copy]").addEventListener("click", () => void copy(code.textContent, mcpStatus, "Setup copied."));
    mcp.querySelector("[data-agent-mcp-copy-token]").addEventListener("click", () => void copy(token.textContent, mcpStatus, "Token copied."));
    create.addEventListener("click", async () => {
        create.disabled = true;
        creating = true;
        const close = mcp.querySelector('button[type="submit"]');
        close.disabled = true;
        try {
            const { token: value } = await post("/api/v1/account/api-keys", {
                name: "Openstead MCP", workspaceId: workspace.value, scope: "read", expiresDays: 30,
            });
            token.textContent = value;
            secret.hidden = false;
            mcpStatus.textContent = "Token created for " + workspace.selectedOptions[0].text + ".";
        } catch (error) {
            create.disabled = false;
            mcpStatus.textContent = error.message;
        } finally {
            close.disabled = false;
            creating = false;
        }
    });

    const form = byok.querySelector("[data-agent-byok-form]");
    const status = byok.querySelector("[data-agent-byok-status]");
    const save = byok.querySelector("[data-agent-byok-save]");
    const remove = byok.querySelector("[data-agent-byok-remove]");
    const label = root.querySelector("[data-agent-provider-label]");

    function showProvider({ configured, platformAvailable }) {
        remove.hidden = !configured;
        save.textContent = configured ? "Replace key" : "Save key";
        label.textContent = configured ? "OpenRouter · Your key" : "OpenRouter";
        status.textContent = configured ? "Your key is active."
            : platformAvailable ? "Openstead’s OpenRouter key is active." : "Add a key to enable OpenRouter.";
    }

    async function updateProvider(method) {
        save.disabled = remove.disabled = true;
        status.textContent = "";
        try {
            showProvider(await mutate(method, endpoint, method === "POST" ? { key: form.elements.key.value } : {}));
            form.reset();
            void reload();
        } catch (error) {
            status.textContent = error.message;
        } finally {
            save.disabled = remove.disabled = false;
        }
    }

    const settings = request(endpoint);
    settings.then(showProvider).catch(() => {});
    root.querySelector("[data-agent-open-provider]").addEventListener("click", async () => {
        byok.showModal();
        save.disabled = remove.disabled = true;
        try {
            showProvider(await request(endpoint));
        } catch (error) {
            status.textContent = error.message;
        } finally {
            save.disabled = remove.disabled = false;
        }
    });
    byok.addEventListener("close", () => form.reset());
    form.addEventListener("submit", event => {
        event.preventDefault();
        void updateProvider("POST");
    });
    remove.addEventListener("click", () => void updateProvider("DELETE"));
}
