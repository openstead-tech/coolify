import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const origin = new URL(process.env.V3_ORIGIN);
assert.equal(origin.href, origin.origin + '/', 'V3_ORIGIN must be an origin');
const gatewayOnly = process.argv.includes('--gateway-only');
const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
const renderPilot = ['openstead-v3-web.onrender.com', 'v3.dashboard.openstead.tech'].includes(origin.hostname);
assert.ok(origin.protocol === 'https:' || (gatewayOnly && loopback), 'Use HTTPS for a staging release check');
if (!gatewayOnly) assert.ok(renderPilot || /^v3-staging\./.test(origin.hostname), 'Use an isolated V3 staging dashboard origin');

function get(url, options = {}) {
    return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...options });
}

async function checkGateway() {
    const closed = [
        '/api/v1/servers', '/api/v1/private-keys', '/canvas/api/projects', '/horizon',
        '/admin', '/server', '/security/integration-tokens', '/livewire/upload-file',
        '/openstead-api/api/v1/admin',
    ];
    await Promise.all(closed.map(async path => {
        assert.equal((await get(new URL(path, origin))).status, 404, path);
    }));
    assert.equal((await get(new URL('/login', origin))).status, 200, 'Managed login');
    const invitation = await get(new URL('/invite?token=preview-smoke-fixture', origin));
    assert.equal(invitation.status, 200, 'Managed invitation page');
    assert.match(await invitation.text(), /data-mode="invite"/, 'Managed invitation flow');
    assert.equal((await get(new URL('/openstead-api/api/invitations/accept', origin))).status, 403,
        'Invitation acceptance requires POST');
    assert.equal((await get(new URL('/site.webmanifest', origin))).status, 200, 'Dashboard assets');
    assert.equal((await get(new URL('/login', origin), { method: 'POST' })).status, 403, 'Native login');
    assert.equal((await get(new URL('/openstead-api/api/v1/catalog', origin))).status, 401, 'Managed API authentication');
    const fixtureId = '00000000-0000-4000-8000-000000000001';
    const diagnosis = new URL(`/openstead-api/api/v1/workspaces/${fixtureId}/services/${fixtureId}/deploys/${fixtureId}/diagnosis`, origin);
    assert.equal((await get(diagnosis)).status, 401, 'Deployment diagnosis requires authentication');
    assert.equal((await get(diagnosis, { method: 'POST' })).status, 403, 'Deployment diagnosis is read-only');
    const repair = new URL(diagnosis.href.replace(/diagnosis$/, 'repair'));
    assert.equal((await get(repair)).status, 401, 'Repair previews require authentication');
    assert.equal((await get(repair, { method: 'DELETE' })).status, 403, 'Repair route rejects unsupported mutations');
    const agent = await get(new URL('/agent', origin));
    assert.ok([200, 302].includes(agent.status), 'Agent page or sign-in redirect');
    if (agent.status === 302) assert.match(agent.headers.get('location') ?? '', /\/login(?:\?|$)/);
    else assert.match(await agent.text(), /data-openstead-agent/, 'Agent workspace');
    const explanation = new URL(diagnosis.href.replace(/diagnosis$/, 'explanation'));
    assert.equal((await get(explanation)).status, 401, 'AI explanations require authentication');
    console.log('Customer gateway checks passed.');
}

async function checkRelease() {
    const {
        V3_WORKSPACE_ID: workspace, V3_SERVICE_ID: serviceId, V3_STAGING_TOKEN: token,
        V3_GOOD_SHA: goodSha, V3_BROKEN_SHA: brokenSha, V3_CUSTOM_HOST: customHost, V3_BODY_MARKER: marker,
    } = process.env;
    for (const value of [workspace, serviceId]) assert.match(value ?? '', /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
    for (const sha of [goodSha, brokenSha]) assert.match(sha ?? '', /^[a-f0-9]{40}$/);
    assert.notEqual(goodSha, brokenSha);
    assert.ok(token?.startsWith('rnv_'), 'Set V3_STAGING_TOKEN to the staging workspace token');
    assert.match(customHost ?? '', /^v3-release-check\.[a-z0-9.-]+$/);
    assert.ok(marker?.length >= 12, 'Set a unique V3_BODY_MARKER for the healthy fixture');

    const workspacePath = '/api/v1/workspaces/' + workspace;
    const path = workspacePath + '/services/' + serviceId;
    async function api(endpoint, payload) {
        const headers = { Authorization: 'Bearer ' + token };
        if (payload) Object.assign(headers, { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() });
        const response = await get(new URL('/openstead-api' + endpoint, origin), {
            headers, ...(payload && { method: 'POST', body: JSON.stringify(payload) }),
        });
        assert.ok(response.ok, `Openstead rejected ${endpoint} with HTTP ${response.status}`);
        return response.json();
    }

    const { workspace: selected } = await api(workspacePath);
    assert.match(selected.name, /^V3 staging release check(?: |$)/, 'Use a disposable staging workspace');
    const { service } = await api(path);
    assert.match(service.name, /^v3-release-check-/, 'Use a disposable staging service');
    assert.ok(service.kind === 'web' && !service.archived && service.configuration.sourceType === 'repository'
        && service.configuration.autoDeploy === 'off' && service.configuration.platformDomainEnabled,
    'Use an active repository-backed web service with automatic deployments off and its managed subdomain enabled');
    const { capabilities } = await api('/api/v1/catalog');
    assert.ok(capabilities.deployments && capabilities.workerOnline, 'Staging deployment worker is unavailable');

    const healthy = await deploy(goodSha, 'live');
    const current = (await api(path)).service;
    assert.equal(current.liveDeploymentId, healthy.id);
    const generated = new URL(current.url);
    assert.ok(generated.protocol === 'https:' && generated.hostname.endsWith('.ostead.click'), 'Expected a managed HTTPS URL');
    const { items } = await api(path + '/domains');
    assert.ok(items.some(item => item.name === customHost && item.status === 'verified'
        && item.certificateStatus === 'issued'), 'The fixture custom domain needs active HTTPS');
    const appHosts = [generated.hostname, customHost];

    async function probe() {
        await Promise.all(appHosts.map(async host => {
            const url = new URL('https://' + host);
            url.searchParams.set('release-check', randomUUID());
            const response = await get(url, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
            assert.ok(response.ok, `${host} returned HTTP ${response.status}`);
            assert.ok((await response.text()).includes(marker), `${host} lost the healthy release marker`);
        }));
    }

    let checks = 0;
    let interruptions = 0;
    let firstInterruption;
    await probe();
    const broken = await deploy(brokenSha, 'failed', async () => {
        checks++;
        try {
            await probe();
        } catch (error) {
            interruptions++;
            firstInterruption ??= error.message;
        }
    });
    assert.ok(broken.steps?.some(step => step.name === 'deploying'), 'The broken release must reach the runtime');
    assert.equal(broken.failure?.source, 'application', 'Expected evidence of an application failure');
    assert.equal(broken.failure?.code, 'application_exited', 'Expected a release-scoped nonzero exit');
    assert.equal(broken.failure?.recoveryFailed, false, 'Failed to verify the previous release');
    const recovered = (await api(path)).service;
    assert.equal(recovered.liveDeploymentId, healthy.id, 'The failed release changed the live deployment');
    await probe();
    assert.equal(interruptions, 0, `${interruptions}/${checks} ingress probes failed. First failure: ${firstInterruption}`);
    console.log(`Healthy release ${healthy.id} survived failed release ${broken.id} across ${checks} HTTPS probe rounds.`);

    async function deploy(sha, expectedStatus, observe = async () => {}) {
        const { deployment: started } = await api(path + '/deploys', { commitSha: sha });
        console.log(`Queued release ${started.id} expecting ${expectedStatus}.`);
        const deadline = Date.now() + 20 * 60 * 1000;
        while (Date.now() < deadline) {
            const [{ deployment }] = await Promise.all([api(path + '/deploys/' + started.id), observe()]);
            if (['live', 'failed', 'cancelled', 'superseded'].includes(deployment.status)) {
                assert.equal(deployment.commitSha, sha, 'Unexpected release commit');
                assert.equal(deployment.status, expectedStatus, `Release ${started.id} ended unexpectedly`);
                return deployment;
            }
            await delay(2000);
        }
        throw new Error(`Release ${started.id} did not finish within 20 minutes`);
    }
}

await checkGateway();
if (!gatewayOnly) await checkRelease();
