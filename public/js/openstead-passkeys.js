import { post, request } from './openstead-api.js';

const auth = '/api/auth/browser/v1';

export function passkeysSupported() {
    return window.isSecureContext && !!window.PublicKeyCredential && !!navigator.credentials;
}

function decode(value) {
    return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), character => character.charCodeAt(0));
}

function encode(buffer) {
    return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function descriptors(items) {
    return items?.map(item => ({ ...item, id: decode(item.id) }));
}

async function credential(kind, options) {
    if (!passkeysSupported()) throw new Error('Passkeys require a supported browser and a secure Openstead origin.');
    const key = await navigator.credentials[kind]({ publicKey: options });
    if (!key) throw new Error('The passkey request was cancelled.');
    const response = { clientDataJSON: encode(key.response.clientDataJSON) };
    if (kind === 'create') {
        response.attestationObject = encode(key.response.attestationObject);
        response.transports = key.response.getTransports?.() ?? [];
    } else {
        response.authenticatorData = encode(key.response.authenticatorData);
        response.signature = encode(key.response.signature);
        response.userHandle = key.response.userHandle ? encode(key.response.userHandle) : null;
    }
    return { id: key.id, type: key.type, rawId: encode(key.rawId), response,
        clientExtensionResults: key.getClientExtensionResults() };
}

export async function authenticatePasskey(mode) {
    const endpoint = auth + '/auth/webauthn/' + mode;
    const { data } = await request(endpoint);
    const options = data.request_options.publicKey;
    return post(endpoint, { credential: await credential('get', { ...options, challenge: decode(options.challenge),
        allowCredentials: descriptors(options.allowCredentials), userVerification: 'required' }) });
}

export async function registerPasskey(name) {
    const endpoint = auth + '/account/authenticators/webauthn';
    const { data } = await request(endpoint + '?passwordless');
    const options = data.creation_options.publicKey;
    return post(endpoint, { name, passwordless: true, credential: await credential('create', {
        ...options, challenge: decode(options.challenge), user: { ...options.user, id: decode(options.user.id) },
        excludeCredentials: descriptors(options.excludeCredentials),
    }) });
}
