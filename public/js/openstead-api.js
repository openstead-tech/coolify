// Keep the managed flow on the Openstead browser session, distinct from
// Coolify's self-hosted team and server credentials.
const api = "/openstead-api";
export const recordId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

class RequestError extends Error {
    constructor(status, body) {
        super(body?.errors?.map(({ message }) => message).filter(Boolean).join(" ") || "Openstead could not complete the request.");
        this.status = status;
        this.meta = body?.meta;
        this.data = body?.data;
        this.hasErrors = !!body?.errors?.length;

    }
}

export async function request(path, { signal, timeout = 15000, ...options } = {}) {
    const timeoutSignal = AbortSignal.timeout(timeout);
    const response = await fetch(api + path, { ...options, credentials: "same-origin", cache: "no-store",
        signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) throw new RequestError(response.status, body);
    return body;
}

export function post(path, payload, requestId) {
    return mutate("POST", path, payload, requestId);
}

export async function mutate(method, path, payload = {}, requestId) {
    const { csrfToken } = await request("/api/bootstrap");
    return request(path, {
        method,
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
            ...(requestId && { "Idempotency-Key": requestId }),
        },
        body: JSON.stringify(payload),
    });
}
