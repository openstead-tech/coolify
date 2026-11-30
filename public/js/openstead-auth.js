import { mutate, post, request } from './openstead-api.js';
import { authenticatePasskey, passkeysSupported } from './openstead-passkeys.js';

const auth = '/api/auth/browser/v1';
const endpoints = {
    login: '/auth/login', register: '/auth/signup', forgot: '/auth/password/request',
    reset: '/auth/password/reset', mfa: '/auth/2fa/authenticate',
    verify: '/auth/email/verify', 'complete-signup': '/auth/provider/signup',
};
const pendingModes = { mfa_authenticate: 'mfa', verify_email: 'verify', provider_signup: 'complete-signup' };
const href = (path, params = {}) => path + '?' + new URLSearchParams(params);

function destination(params) {
    const next = params.get('next');
    if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
    const url = new URL(next, location.origin);
    return url.origin === location.origin && ['/projects', '/onboarding', '/dashboard/canvas', '/dashboard/billing'].includes(url.pathname)
        ? url.pathname + url.search : '/';
}

function mount(root) {
    const params = new URLSearchParams(location.search);
    const mode = root.dataset.mode;
    const form = root.querySelector('[data-auth-form]');
    const error = root.querySelector('[data-auth-error]');
    const status = root.querySelector('[data-auth-status]');
    const passkey = root.querySelector('[data-auth-passkey]');
    const key = params.get('key');
    const next = destination(params);
    let busy = false;

    function show(target, message) {
        target.textContent = message;
        target.hidden = !message;
    }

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
        show(error, '');
        show(status, '');
        root.setAttribute('aria-busy', 'true');
        try {
            await action();
        } catch (failure) {
            if (!(failure.status === 401 && advance(failure, false))) {
                show(error, failure.name === 'NotAllowedError' ? 'Passkey request cancelled. Try again or use another sign-in method.' : failure.message);
            }
        } finally {
            busy = false;
            root.removeAttribute('aria-busy');
        }
    }

    if (form) form.addEventListener('submit', event => {
        event.preventDefault();
        void run(async () => {
            const data = Object.fromEntries(new FormData(form));
            if (form.elements.password) form.elements.password.value = '';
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
    }).catch(() => show(error, 'Sign-in providers could not be loaded.'));

    if (mode === 'callback') void run(async () => {
        if (params.has('error')) {
            location.replace(href('/login', { error: params.get('error'), next }));
            return;
        }
        if (!advance(await request(auth + '/auth/session'))) throw new Error('Could not finish signing in.');
    });
    if (mode === 'login' && params.has('error')) show(error, params.get('error') === 'account_exists'
        ? 'This email already has an account. Sign in with your original method.'
        : 'Sign-in was cancelled or could not be completed.');
}

const page = document.querySelector('[data-openstead-auth]');
if (page) mount(page);

document.addEventListener('submit', event => {
    if (!event.target.matches('[data-openstead-logout]')) return;
    event.preventDefault();
    const form = event.target;
    const status = form.querySelector('[role=alert]');
    void mutate('DELETE', auth + '/auth/session').catch(error => {
        if (error.status !== 401) throw error;
    }).then(() => location.replace('/login')).catch(error => { status.textContent = error.message; });
});
