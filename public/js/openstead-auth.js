import { notify } from "./openstead-ui.js";
import { mutate, post, request } from './openstead-api.js';
import { authenticatePasskey, passkeysSupported } from './openstead-passkeys.js';

const auth = '/api/auth/browser/v1';
const endpoints = {
    login: '/auth/login', register: '/auth/signup', forgot: '/auth/password/request',
    reset: '/auth/password/reset', mfa: '/auth/2fa/authenticate',
    verify: '/auth/email/verify', 'complete-signup': '/auth/provider/signup',
    'email-code': '/auth/code/request', 'confirm-code': '/auth/code/confirm',
};
const pendingModes = { mfa_authenticate: 'mfa', verify_email: 'verify', provider_signup: 'complete-signup', login_by_code: 'confirm-code' };
const href = (path, params = {}) => path + '?' + new URLSearchParams(params);

function destination(params) {
    const next = params.get('next');
    if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
    const url = new URL(next, location.origin);
    return url.origin === location.origin && ['/projects', '/onboarding', '/dashboard/canvas', '/dashboard/billing', '/agent', '/invite'].includes(url.pathname)
        ? url.pathname + url.search : '/';
}

async function mountInvitation(root) {
    const token = new URLSearchParams(location.search).get('token');
    const status = root.querySelector('[data-auth-status]');
    const accept = root.querySelector('[data-invite-accept]');
    const signIn = root.querySelector('[data-invite-sign-in]');
    function show(message) {
        status.textContent = message;
        status.hidden = false;
    }
    if (!/^[A-Za-z0-9_-]{20,128}$/.test(token ?? '')) {
        show('This invitation link is invalid. Ask a workspace admin for a new link.');
        return;
    }
    const signInUrl = href('/login', { next: href('/invite', { token }) });
    signIn.href = signInUrl;
    try {
        await request('/api/me');
    } catch (error) {
        if (error.status === 401) signIn.hidden = false;
        else show(error.message);
        return;
    }
    accept.hidden = false;
    accept.onclick = async () => {
        accept.disabled = true;
        try {
            const { workspaceId } = await post('/api/invitations/accept', { token });
            location.replace(href('/projects', { workspace: workspaceId }));
        } catch (error) {
            if (error.status === 401) location.replace(signInUrl);
            else notify(error.message, 'danger');
        } finally {
            accept.disabled = false;
        }
    };
}

function mount(root) {
    const params = new URLSearchParams(location.search);
    const mode = root.dataset.mode;
    if (mode === 'invite') {
        void mountInvitation(root);
        return;
    }
    const form = root.querySelector('[data-auth-form]');
    const status = root.querySelector('[data-auth-status]');
    const passkey = root.querySelector('[data-auth-passkey]');
    const key = params.get('key');
    const next = destination(params);
    let busy = false;
    const challenge = form?.querySelector('[data-auth-turnstile]');
    const submit = form?.querySelector('button[type=submit]');
    let siteKey;
    let widget;
    let token;

    function show(target, message) {
        target.textContent = message;
        target.hidden = !message;
    }

    if (challenge) request('/api/bootstrap').then(({ turnstileSiteKey }) => {
        siteKey = turnstileSiteKey || '';
        if (!siteKey) {
            submit.disabled = false;
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        const invalidate = () => {
            token = undefined;
            submit.disabled = true;
        };
        script.onload = () => {
            widget = window.turnstile.render(challenge, {
                sitekey: siteKey,
                action: mode === 'forgot' ? 'password_reset' : 'signup',
                theme: 'auto',
                size: 'flexible',
                appearance: 'interaction-only',
                'response-field': false,
                callback(value) {
                    token = value;
                    submit.disabled = busy;
                },
                'expired-callback': invalidate,
                'timeout-callback': invalidate,
                'error-callback': () => {
                    invalidate();
                    notify('The security check could not load. Refresh the page to try again.', "danger");
                },
            });
        };
        script.onerror = () => notify('The security check could not load. Refresh the page to try again.', "danger");
        document.head.append(script);
    }).catch(() => notify('The security check could not load. Refresh the page to try again.', "danger"));

    if (mode === 'complete-signup') request(auth + '/auth/provider/signup').then(({ data }) => {
        const email = form.elements.email;
        const primary = data?.email?.find(address => address.primary && address.verified);
        if (!email.value && primary) email.value = primary.email;
    }).catch(() => notify('Could not load your provider details. Sign in with your provider again.', "danger"));

    function advance(result, authenticated = true) {
        if (authenticated && result.meta?.is_authenticated) {
            location.replace(next);
            return true;
        }
        for (const flow of result.data?.flows ?? []) {
            const target = pendingModes[flow.id];
            if (flow.is_pending && target) {
                if (target === 'verify' && !key) {
                    show(status, 'Check your inbox for a verification link.');
                } else if (target !== mode) {
                    location.replace(href('/login', { mode: target, next }));
                } else {
                    return false;
                }
                return true;
            }
        }
        return false;
    }

    async function run(action) {
        if (busy) return;
        busy = true;
        show(status, '');
        root.setAttribute('aria-busy', 'true');
        try {
            await action();
        } catch (failure) {
            if (!(failure.status === 401 && advance(failure, false))) {
                notify(failure.name === 'NotAllowedError' ? 'Passkey request cancelled. Try again or use another sign-in method.' : failure.message, "danger");
            }
        } finally {
            busy = false;
            if (siteKey && submit) submit.disabled = !token;
            root.removeAttribute('aria-busy');
        }
    }

    if (form) form.addEventListener('submit', event => {
        event.preventDefault();
        void run(async () => {
            const data = Object.fromEntries(new FormData(form));
            if (challenge && (siteKey === undefined || (siteKey && !token))) {
                throw new Error('Complete the security check and try again.');
            }
            if (siteKey) {
                data.turnstileToken = token;
                token = undefined;
                submit.disabled = true;
            }
            if (mode === 'reset' || mode === 'verify') {
                if (!key) throw new Error('Open the link from your Openstead email to continue.');
                data.key = key;
            }
            try {
                const result = await post(auth + endpoints[mode], data);
                if (mode === 'forgot') show(status, 'If an account exists, we’ll send a password reset link.');
                else if (!advance(result)) {
                    if (mode === 'reset') show(status, 'Password updated. You can now sign in.');
                    else if (mode === 'verify') show(status, 'Email verified. You can now sign in.');
                    else throw new Error('Could not complete sign-in.');
                }
            } catch (failure) {
                // Allauth can signal a completed reset or verification with an unauthenticated session.
                if (!failure.hasErrors && failure.status === 401 && mode === 'reset') {
                    show(status, 'Password updated. You can now sign in.');
                } else if (!failure.hasErrors && failure.status === 401 && mode === 'verify') {
                    if (!advance(failure, false)) show(status, 'Email verified. You can now sign in.');
                } else throw failure;
            } finally {
                if (widget !== undefined) window.turnstile.reset(widget);
            }
        });
    });
    if (passkey) {
        if (mode === 'mfa') passkey.textContent = 'Verify with a passkey';
        passkey.hidden = !passkeysSupported();
        passkey.onclick = () => void run(async () => {
            if (!advance(await authenticatePasskey(mode === 'mfa' ? 'authenticate' : 'login'))) {
                throw new Error('Could not complete passkey sign-in.');
            }
        });
    }

    const providers = root.querySelectorAll('[data-auth-provider]');
    if (providers.length) request('/api/bootstrap').then(({ providers: available }) => {
        for (const button of providers) {
            button.hidden = !available.includes(button.dataset.authProvider);
            button.onclick = () => void run(async () => {
                const { csrfToken } = await request('/api/bootstrap');
                const redirect = document.createElement('form');
                redirect.method = 'POST';
                redirect.action = '/openstead-api' + auth + '/auth/provider/redirect';
                const callback = new URL(href('/auth/callback', { next }), location.origin);
                const values = { provider: button.dataset.authProvider, process: 'login',
                    callback_url: callback.href, csrfmiddlewaretoken: csrfToken };
                for (const [name, value] of Object.entries(values)) {
                    const input = document.createElement('input');
                    Object.assign(input, { type: 'hidden', name, value });
                    redirect.append(input);
                }
                document.body.append(redirect);
                redirect.submit();
            });
        }
        root.querySelector('[data-auth-providers]').hidden = ![...providers].some(button => !button.hidden);
    }).catch(() => notify('Sign-in providers could not be loaded.', "danger"));

    if (mode === 'callback') void run(async () => {
        if (params.has('error')) {
            location.replace(href('/login', { error: params.get('error'), next }));
            return;
        }
        if (!advance(await request(auth + '/auth/session'))) throw new Error('Could not finish signing in.');
    });
    if (mode === 'login' && params.has('error')) notify(params.get('error') === 'account_exists'
        ? 'This email already has an account. Sign in with your original method.'
        : 'Sign-in was cancelled or could not be completed.', 'danger');
}

const page = document.querySelector('[data-openstead-auth]');
if (page) mount(page);

document.addEventListener('submit', event => {
    if (!event.target.matches('[data-openstead-logout]')) return;
    event.preventDefault();
    void mutate('DELETE', auth + '/auth/session').catch(error => {
        if (error.status !== 401) throw error;
    }).then(() => location.replace('/login')).catch(error => notify(error.message, 'danger'));
});
