import { mutate, post, request } from "./openstead-api.js";
import { authenticatePasskey, passkeysSupported, registerPasskey } from "./openstead-passkeys.js";
import { button, createElement as el, field, form, link, table } from "./openstead-ui.js";

const auth = "/api/auth/browser/v1";
const totp = auth + "/account/authenticators/totp";
const recovery = auth + "/account/authenticators/recovery-codes";
const passkey = auth + "/account/authenticators/webauthn";
const date = value => value ? new Date(value).toLocaleString() : "—";
const note = text => el("p", text, "text-sm text-neutral-600 dark:text-fg-dim");

function section(title, description, ...contents) {
    const card = el("section", null, "openstead-account-section rounded-xl border border-neutral-200 bg-white p-4 dark:border-white/10 dark:bg-panel sm:p-5");
    const header = el("header", null, "mb-4 space-y-1");
    header.append(el("h2", title, "text-base! font-semibold!"));
    if (description) header.append(note(description));
    const body = el("div", null, "min-w-0 space-y-3");
    body.append(...contents);
    card.append(header, body);
    return card;
}

export function modal(title, description) {
    const dialog = el("dialog", null, "openstead-settings-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-2rem))] overflow-y-auto rounded-xl border border-neutral-200 bg-white p-5 text-black shadow-xl backdrop:bg-black/50 dark:border-white/10 dark:bg-panel dark:text-fg");
    const heading = el("h2", title, "text-lg! font-semibold!");
    const close = button("Close", () => dialog.close());
    const header = el("header", null, "mb-3 flex items-start justify-between gap-3");
    const body = el("div", null, "space-y-4");
    const failure = el("p", null, "text-sm text-error empty:hidden");
    failure.setAttribute("role", "alert");
    heading.id = "openstead-dialog-" + crypto.randomUUID();
    dialog.setAttribute("aria-labelledby", heading.id);
    header.append(heading, close);
    dialog.append(header);
    if (description) dialog.append(note(description));
    dialog.append(failure, body);
    const opener = document.activeElement;
    let busy = false;
    const closed = new Promise(resolve => dialog.addEventListener("close", () => {
        dialog.remove();
        if (opener?.isConnected) opener.focus();
        resolve();
    }, { once: true }));
    dialog.addEventListener("cancel", event => {
        if (busy) event.preventDefault();
    });
    document.body.append(dialog);
    dialog.showModal();
    return {
        body,
        closed,
        close: () => dialog.close(),
        async act(action) {
            if (busy || !dialog.open) return;
            failure.textContent = "";
            busy = close.disabled = body.inert = true;
            try {
                await action();
            } catch (error) {
                if (error.name !== "AbortError") failure.textContent = error.message;
            } finally {
                busy = close.disabled = body.inert = false;
                if (dialog.open && document.activeElement === dialog) {
                    (body.querySelector("input, button") || close).focus();
                }
            }
        },
    };
}

function copyField(label, value, multiline = false) {
    const wrap = field("copy-value", label, { value, type: multiline ? "textarea" : "text" });
    const input = wrap.lastElementChild;
    input.readOnly = true;
    input.classList.add("font-mono");
    if (multiline) input.rows = Math.min(value.split("\n").length + 1, 12);
    input.addEventListener("focus", () => input.select());
    const status = el("span", null, "text-xs text-neutral-600 dark:text-fg-dim");
    status.setAttribute("role", "status");
    const copy = button(multiline ? "Copy codes" : "Copy", async () => {
        try {
            await navigator.clipboard.writeText(value);
            status.textContent = "Copied.";
        } catch {
            input.focus();
            input.select();
            status.textContent = "Use your device’s copy command.";
        }
    });
    const row = el("div", null, "flex flex-wrap items-center gap-2");
    row.append(copy, status);
    const area = el("div", null, "space-y-2");
    area.append(wrap, row);
    return area;
}

function authField(name, label, options = {}) {
    const item = field(name, label, { required: true, type: options.type });
    const control = item.lastElementChild;
    control.autocomplete = options.autocomplete || "one-time-code";
    if (options.sixDigits) {
        control.inputMode = "numeric";
        control.pattern = "[0-9]{6}";
        control.maxLength = 6;
    }
    return item;
}

function confirmAction(title, description, label, callback, danger = false) {
    const box = modal(title, description);
    const control = button(label, () => void box.act(async () => {
        await callback();
        box.close();
    }), { primary: !danger, danger });
    box.body.append(control);
}

async function verifyIdentity(error) {
    const methods = error.data?.flows || [];
    const mfa = methods.flatMap(method => method.id === "mfa_reauthenticate" ? method.types || [] : []);
    const box = modal("Confirm your identity", "Verify that it’s you to continue.");
    let confirmed = false;
    const confirm = action => void box.act(async () => {
        await action();
        confirmed = true;
        box.close();
    });
    if (methods.some(method => method.id === "reauthenticate")) {
        box.body.append(form([authField("password", "Password", { type: "password", autocomplete: "current-password" })],
            "Confirm password", data => confirm(() => post(auth + "/auth/reauthenticate", data))));
    }
    if (mfa.some(type => ["totp", "recovery_codes"].includes(type))) {
        box.body.append(form([authField("code", "Authenticator or recovery code")],
            "Confirm code", data => confirm(() => post(auth + "/auth/2fa/reauthenticate", data))));
    }
    if (mfa.includes("webauthn") && passkeysSupported()) {
        box.body.append(button("Use a passkey", () => confirm(() => authenticatePasskey("reauthenticate"))));
    }
    if (!box.body.children.length) box.body.append(note("Sign in again to continue with this change."));
    await box.closed;
    if (!confirmed) throw new DOMException("Identity confirmation cancelled.", "AbortError");
}

async function protectedAction(action) {
    try {
        return await action();
    } catch (error) {
        if (error.status !== 401 || !error.meta?.is_authenticated) throw error;
        await verifyIdentity(error);
        return action();
    }
}

export async function renderProfile(panel, run, status, securityHref) {
    const { profile } = await request("/api/v1/profile");
    const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase();
    const identity = el("div", null, "mb-5 flex min-w-0 items-center gap-3");
    const avatar = el("span", initials || profile.email.charAt(0).toUpperCase(), "grid size-14 shrink-0 place-items-center rounded-full border border-neutral-200 bg-neutral-100 text-xl font-semibold dark:border-white/10 dark:bg-white/10");
    avatar.setAttribute("aria-hidden", "true");
    const details = el("div", null, "min-w-0");
    details.append(el("p", profile.name, "break-words font-semibold"), el("p", profile.email, "break-all text-sm text-neutral-600 dark:text-fg-dim"));
    identity.append(avatar, details);
    const preferences = form([
        field("name", "Display name", { value: profile.name, required: true }),
        field("timezone", "Time zone", { value: profile.preferences.timezone, required: true }),
        field("deployNotifications", "Deployment emails", { value: profile.preferences.deployNotifications,
            options: [["all", "All deployments"], ["failure", "Failures only"], ["none", "Off"]] }),
    ], "Save changes", ({ name, ...preferences }) => void run(async () => {
        await mutate("PATCH", "/api/v1/profile", { name, preferences });
        await renderProfile(panel, run, status, securityHref);
        status.textContent = "Profile saved.";
    }));
    const name = preferences.elements.name;
    name.autocomplete = "name";
    panel.replaceChildren(section("Profile details", "", identity, preferences),
        section("Sign-in and security", "Manage your password, authenticator app, passkeys, and sessions.",
            link("Account Security", securityHref)));
}

export async function renderSecurity(panel, status) {
    const [methods, sessions, { profile }] = await Promise.all([
        request(auth + "/account/authenticators"), request(auth + "/auth/sessions"), request("/api/v1/profile"),
    ]);
    const authenticators = methods.data || [];
    const enabled = authenticators.some(item => item.type === "totp");
    const recoveryCount = authenticators.find(item => item.type === "recovery_codes")?.unused_code_count;
    async function refresh(message) {
        await renderSecurity(panel, status);
        status.textContent = message;
    }
    async function showCodes(box, method = "GET") {
        const { data } = await protectedAction(() => method === "GET" ? request(recovery) : post(recovery, {}));
        const codes = data?.unused_codes || [];
        if (!codes.length) {
            box.body.replaceChildren(note("There are no unused recovery codes. Generate a new set to restore a backup sign-in method."));
            return;
        }
        box.body.replaceChildren(note("Save these somewhere private. Each code can be used once."),
            copyField("Recovery codes", codes.join("\n"), true));
    }
    function recoveryDialog() {
        const box = modal("Recovery codes");
        box.body.append(note("Fetching recovery codes…"));
        void box.act(() => showCodes(box));
    }
    function setup() {
        const box = modal("Set up an authenticator app", "Scan the QR code with an authenticator app, then enter its six-digit code.");
        box.body.append(note("Preparing your setup key…"));
        void box.act(async () => {
            let metadata;
            try {
                await protectedAction(() => request(totp));
                throw new Error("An authenticator app is already enabled. Close this dialog and refresh the page.");
            } catch (error) {
                if (error.status !== 404 || !error.meta?.secret) throw error;
                metadata = error.meta;
            }
            const pieces = [];
            if (/^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/.test(metadata.qr_code)) {
                const qr = el("img", null, "mx-auto size-48 rounded-lg bg-white p-1");
                qr.src = metadata.qr_code;
                qr.alt = "Scan this QR code in your authenticator app";
                pieces.push(qr);
            }
            const manual = el("details", null, "space-y-2");
            manual.open = !pieces.length;
            manual.append(el("summary", "Use a setup key instead", "cursor-pointer text-sm font-medium"),
                copyField("Setup key", metadata.secret));
            pieces.push(manual);
            const verification = form([authField("code", "Six-digit code", { sixDigits: true })], "Enable two-factor authentication",
                data => void box.act(async () => {
                    await protectedAction(() => post(totp, data));
                    box.close();
                    await refresh("Two-factor authentication enabled.");
                    recoveryDialog();
                }));
            box.body.replaceChildren(...pieces, verification);
        });
    }

    const secondFactor = enabled ? [
        button("View recovery codes", recoveryDialog),
        button("Generate new codes", () => {
            const box = modal("Replace your recovery codes?", "The current set stops working as soon as you generate new codes.");
            box.body.append(button("Generate codes", () => void box.act(async () => {
                await showCodes(box, "POST");
                await refresh("Recovery codes replaced.");
            }), { primary: true }));
        }),
        button("Turn off authenticator", () => confirmAction("Turn off the authenticator app?",
            "Future sign-ins will no longer require a code from this app.", "Turn off authenticator", async () => {
                await protectedAction(() => mutate("DELETE", totp));
                await refresh("Authenticator app turned off.");
            }, true)),
    ] : [button("Set up authenticator app", setup, { primary: true })];
    const actions = el("div", null, "flex flex-wrap gap-2");
    actions.append(...secondFactor);

    const keys = authenticators.filter(item => item.type === "webauthn");
    const keyTable = table(["Passkey", "Last used", "Actions"], keys.map(item => [
        item.name || "Passkey", date(item.last_used_at && item.last_used_at * 1000),
        button("Remove", () => confirmAction("Remove this passkey?", "You’ll need another sign-in method on this device.", "Remove passkey", async () => {
            await protectedAction(() => mutate("DELETE", passkey, { authenticators: [item.id] }));
            await refresh("Passkey removed.");
        }, true)),
    ]), "There are no passkeys on this account.");
    const passkeyCard = section("Passkeys", "Sign in with your device’s fingerprint, face recognition, or security key.", keyTable);
    if (passkeysSupported()) passkeyCard.lastElementChild.append(button("Add passkey", () => {
        const box = modal("Add a passkey", "Give this passkey a name so you can recognize it later.");
        box.body.append(form([field("name", "Passkey name", { required: true })], "Continue",
            ({ name }) => void box.act(async () => {
                await protectedAction(() => registerPasskey(name));
                await refresh("Passkey added.");
                box.close();
            })));
    }));
    const sessionTable = table(["Browser", "Last active", "Actions"], (sessions.data || []).map(item => [
        item.user_agent || "Unknown browser", date((item.last_seen_at ?? item.created_at) * 1000),
        item.is_current ? "Current session" : button("Revoke", () => confirmAction("Sign out this session?",
            "The device will need to sign in again.", "Sign out session", async () => {
                await protectedAction(() => mutate("DELETE", auth + "/auth/sessions", { sessions: [item.id] }));
                await refresh("Session revoked.");
            }, true)),
    ]), "No active sessions to show.");
    const passwordTitle = profile.hasPassword ? "Change password" : "Set password";
    const password = button(passwordTitle, () => {
        const box = modal(passwordTitle);
        const inputs = [authField("new_password", "New password", { type: "password", autocomplete: "new-password" })];
        if (profile.hasPassword) inputs.unshift(authField("current_password", "Current password", { type: "password", autocomplete: "current-password" }));
        box.body.append(form(inputs, "Save password", data => void box.act(async () => {
            await protectedAction(() => post(auth + "/account/password/change", data));
            await refresh("Password updated.");
            box.close();
        })));
    });
    panel.replaceChildren(
        section("Two-factor authentication", "Add a sign-in code from an authenticator app.",
            note(enabled ? "Authenticator app enabled." : "Authenticator app is off."),
            ...(Number.isInteger(recoveryCount) ? [note(`${recoveryCount} unused recovery codes`)] : []), actions),
        passkeyCard, section("Password", "", password),
        section("Active sessions", "Review devices currently signed in to your account.", sessionTable),
    );
}

export async function renderApiTokens(panel, status, workspace, writable) {
    const endpoint = "/api/v1/account/api-keys";
    const { keys } = await request(endpoint);
    const records = keys.filter(key => key.workspaceId === workspace.id);
    const rows = records.map(item => [
        item.name, el("code", item.prefix + "…", "break-all font-mono text-xs"), item.scope === "write" ? "Read and write" : "Read only",
        date(item.expiresAt), date(item.lastUsedAt),
        button("Revoke", () => confirmAction("Revoke this API token?", "Requests using this token will stop working immediately.",
            "Revoke token", async () => {
                await mutate("DELETE", endpoint + "/" + item.id);
                await renderApiTokens(panel, status, workspace, writable);
                status.textContent = "Token revoked.";
            }, true)),
    ]);
    const add = button("Create token", () => {
        const box = modal("Create an API token", `This token will have access to ${workspace.name}.`);
        box.body.append(form([
            field("name", "Token name", { required: true }),
            field("scope", "Access", { value: "read", options: writable ? [["read", "Read only"], ["write", "Read and write"]] : [["read", "Read only"]] }),
            field("expiresDays", "Expires after", { value: "30", options: [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["365", "1 year"]] }),
        ], "Create token", data => void box.act(async () => {
            const { token } = await post(endpoint, { ...data, expiresDays: Number(data.expiresDays), workspaceId: workspace.id });
            box.close();
            const secret = modal("Your API token", "Copy it now. Openstead only shows the full token once.");
            secret.body.append(copyField("API token", token));
            try {
                await renderApiTokens(panel, status, workspace, writable);
            } catch {
                status.textContent = "Token created. Refresh to update the list.";
            }
        })));
    }, { primary: true });
    panel.replaceChildren(section("Workspace tokens", "Create scoped credentials for automation and API access.",
        add, table(["Name", "Prefix", "Access", "Expires", "Last used", "Actions"], rows, "No API tokens in this workspace.")));
}
