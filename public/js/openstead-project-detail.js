import { mutate, post, recordId, request } from './openstead-api.js';
import { newResourceURL, notify, safeURL, servicePageURL, urlFor } from './openstead-ui.js?v=routes-1';

const resourceLogos = { postgres: 'postgres', redis: 'redis', mysql: 'mysql' };
const environmentOrder = new Map([['production', 0], ['staging', 1], ['development', 2]]);
const sortEnvironments = (a, b) =>
    (environmentOrder.get(a.name.toLowerCase()) ?? 3) - (environmentOrder.get(b.name.toLowerCase()) ?? 3)
    || a.name.localeCompare(b.name);

export function initializeProjectPage(page, scope) {
    const params = new URLSearchParams(location.search);
    const projectId = params.get('project');
    const environmentId = params.get('environment');
    const workspaceId = params.get('workspace');
    const viewingEnvironment = scope === 'environment';
    page.editing = params.get('settings') === scope;
    let workspacePath;
    let projectsHref;
    let running = false;

    async function run(action) {
        if (running) return;
        running = true;
        page.loading = true;
        try {
            await action();
        } catch (failure) {
            page.needsLogin = failure.status === 401;
            if (!page.needsLogin) notify(failure.message, "danger");
        } finally {
            page.loading = false;
            running = false;
        }
    }

    async function load() {
        const query = { mode: 'overview', strict: '1' };
        if (workspaceId) query.workspace = workspaceId;
        const data = await request(urlFor('/api/v1/console', query));
        if (data.accessError) throw new Error(data.accessError);
        const project = data.projects.find(item => item.id === projectId);
        if (!project) throw new Error('This project is unavailable in the selected workspace.');

        const workspace = data.workspace.id;
        workspacePath = `/api/v1/workspaces/${workspace}`;
        projectsHref = urlFor('/projects', { workspace });
        page.projectsHref = projectsHref;
        const projectParams = { workspace, project: project.id };
        const projectURL = extra => urlFor('/projects', { ...projectParams, ...extra });
        const newResource = environment => newResourceURL({ ...projectParams, environment });
        const services = data.services.filter(service => service.projectId === project.id);
        const byEnvironment = new Map(project.environments.map(environment => [environment.id, []]));
        const unassigned = [];
        for (const service of services) (byEnvironment.get(service.environmentId) ?? unassigned).push(service);
        const environments = [...project.environments].sort(sortEnvironments);
        if (unassigned.length) environments.push({ id: 'unassigned', name: 'No environment' });

        const environment = environmentId
            ? environments.find(item => item.id === environmentId)
            : environments[0];
        if (environmentId && !environment) throw new Error('This environment is unavailable in this project.');
        const admin = ['owner', 'admin'].includes(data.workspace.role);
        const writable = data.workspace.role !== 'viewer';
        const canEditEnvironment = item => item && writable && item.id !== 'unassigned' && (!item.protected || admin);
        page.project = project;
        page.environment = environment ?? null;
        page.projectHref = projectURL();
        page.environmentHref = environment ? projectURL({ environment: environment.id }) : '';
        page.canEdit = viewingEnvironment ? Boolean(canEditEnvironment(environment)) : writable;
        page.canDelete = viewingEnvironment ? page.canEdit : admin;
        page.canManageProject = writable;
        page.projectSettingsHref = writable ? projectURL({ settings: 'project' }) : '';
        page.environmentSettingsHref = canEditEnvironment(environment)
            ? projectURL({ environment: environment.id, settings: 'environment' }) : '';
        page.addResourceHref = canEditEnvironment(environment) ? newResource(environment.id) : '';
        page.sharedVariablesHref = environment && recordId.test(environment.id) ? urlFor('/onboarding', {
            step: 'openstead-workspace', tab: 'env-groups', workspace, environment: environment.id,
        }) : '';
        page.environments = environments.map(({ id, name }) => ({
            id, name, href: projectURL({ environment: id }),
        }));
        const typeLabels = new Map(data.catalog.serviceTypes.map(({ id, name }) => [id, name]));
        page.resources = (environment ? byEnvironment.get(environment.id) ?? unassigned : []).map(service => {
            const status = service.displayStatus || service.status || 'draft';
            const live = ['live', 'ready'].includes(service.status);
            const runtimeStatus = live ? 'running' : status.replaceAll('_', ' ');
            const needsReview = ['failed', 'needs_attention', 'unhealthy', 'unavailable', 'degraded'].includes(status);
            return {
                id: service.id,
                name: service.name,
                href: servicePageURL(service.id),
                domainsHref: ['web', 'static'].includes(service.kind)
                    ? servicePageURL(service.id, { tab: 'domains' }) : '',
                logo: resourceLogos[service.kind] ? '/svgs/resources/' + resourceLogos[service.kind] + '.svg' : '',
                type: typeLabels.get(service.kind) ?? service.kind,
                status: runtimeStatus,
                releaseHref: needsReview && recordId.test(service.deploymentId)
                    ? servicePageURL(service.id, { tab: 'deployments', deployment: service.deploymentId }) : '',
                tone: live || ['ready', 'live', 'running'].includes(status) ? 'bg-emerald-500'
                    : ['failed', 'unhealthy', 'unavailable'].includes(status) ? 'bg-red-500'
                        : ['needs_attention', 'suspended', 'deploying', 'building', 'queued'].includes(status)
                            ? 'bg-warning' : 'bg-neutral-400',
                domain: safeURL(service.url),
            };
        });
        page.canvasHref = urlFor('/dashboard/canvas', {
            ...projectParams, from: 'projects',
            ...(environment && recordId.test(environment.id) && { environment: environment.id }),
        });
        window.dispatchEvent(new CustomEvent('openstead-project-ready', { detail: {
            indexHref: projectsHref,
            project: {
                id: project.id, name: project.name, href: page.projectHref,
                items: data.projects.map(({ id, name }) => ({ id, name, href: urlFor('/projects', { workspace, project: id }) })),
            },
            environment: environmentId && environment ? {
                id: environment.id, name: environment.name, href: page.environmentHref,
                items: environments.map(({ id, name }) => ({ id, name, href: projectURL({ environment: id }) })),
            } : null,
        } }));
        page.needsLogin = false;
        page.ready = true;
        document.title = `${viewingEnvironment && environment ? environment.name + ' · ' : ''}${project.name} | Openstead`;
    }

    const recordPath = () => workspacePath + (viewingEnvironment
        ? '/environments/' + page.environment.id : '/projects/' + projectId);

    page.signIn = form => run(async () => {
        const credentials = Object.fromEntries(new FormData(form));
        form.elements.password.value = '';
        await post('/api/auth/browser/v1/auth/login', credentials);
        await load();
    });

    page.createEnvironment = form => {
        if (page.loading || !page.canManageProject) return;
        return run(async () => {
            const { name } = Object.fromEntries(new FormData(form));
            await post(workspacePath + '/environments', { name, projectId });
            window.dispatchEvent(new CustomEvent('close-modal'));
            form.reset();
            await load();
            notify('Environment created.');
        });
    };

    page.saveSettings = form => {
        if (page.loading || !page.canEdit) return;
        return run(async () => {
            await mutate('PATCH', recordPath(), Object.fromEntries(new FormData(form)));
            await load();
            notify(viewingEnvironment ? 'Environment saved.' : 'Project saved.');
        });
    };

    page.deleteRecord = form => {
        if (page.loading || !page.canDelete) return;
        return run(async () => {
            const payload = Object.fromEntries(new FormData(form));
            if (payload.confirm !== (page.environment ?? page.project).name) {
                throw new Error('Enter the exact name to confirm.');
            }
            await mutate('DELETE', recordPath(), payload);
            location.assign(viewingEnvironment ? page.projectHref : projectsHref);
        });
    };

    return run(load);
}
