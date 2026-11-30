import { mutate, post, recordId, request } from './openstead-api.js';
import { safeURL, urlFor } from './openstead-ui.js';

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
    const storedView = localStorage.getItem(`openstead.${scope}.view`);
    const requestedView = params.get('view');
    const initialView = requestedView === 'list' ? 'table' : requestedView ?? storedView;
    if (['table', 'grid'].includes(initialView)) page.viewMode = initialView;
    page.editing = params.get('settings') === scope;
    let workspacePath;
    let projectsHref;

    async function run(action, form) {
        page.loading = true;
        page.error = page.notice = '';
        const feedback = form?.querySelector('[data-confirm-error]');
        if (feedback) feedback.hidden = true;
        try {
            await action();
        } catch (failure) {
            if (feedback) {
                feedback.textContent = failure.message;
                feedback.hidden = false;
            } else {
                page.needsLogin = failure.status === 401;
                if (!page.needsLogin) page.error = failure.message;
            }
        } finally {
            page.loading = false;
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
        const projectParams = { workspace, project: project.id };
        const projectURL = extra => urlFor('/projects', { ...projectParams, ...extra });
        const newResource = environment => urlFor('/onboarding', {
            step: 'openstead-deploy', ...projectParams, environment,
        });
        const services = data.services.filter(service => service.projectId === project.id);
        const byEnvironment = new Map(project.environments.map(environment => [environment.id, []]));
        const unassigned = [];
        for (const service of services) (byEnvironment.get(service.environmentId) ?? unassigned).push(service);
        const environments = [...project.environments].sort(sortEnvironments);
        if (unassigned.length) environments.push({ id: 'unassigned', name: 'No environment' });

        const environment = viewingEnvironment ? environments.find(item => item.id === environmentId) : null;
        if (viewingEnvironment && !environment) throw new Error('This environment is unavailable in this project.');
        const admin = ['owner', 'admin'].includes(data.workspace.role);
        const writable = data.workspace.role !== 'viewer';
        const canEditEnvironment = item => writable && item.id !== 'unassigned' && (!item.protected || admin);
        page.project = project;
        page.environment = environment;
        page.projectHref = projectURL();
        page.environmentHref = environment ? projectURL({ environment: environment.id }) : '';
        page.canEdit = environment ? canEditEnvironment(environment) : writable;
        page.canDelete = environment ? canEditEnvironment(environment) : admin;
        page.settingsHref = projectURL({
            ...(environment && { environment: environment.id }), settings: scope,
        });
        page.addResourceHref = environment && page.canEdit ? newResource(environment.id) : '';
        page.sharedVariablesHref = urlFor('/onboarding', {
            step: 'openstead-workspace', tab: 'env-groups', workspace,
            ...(recordId.test(environmentId) && { environment: environmentId }),
        });

        if (environment) {
            const environmentServices = byEnvironment.get(environment.id) ?? unassigned;
            const typeLabels = new Map(data.catalog.serviceTypes.map(({ id, name }) => [id, name]));
            page.resources = environmentServices.map(service => ({
                uuid: service.id,
                name: service.name,
                description: service.configuration?.description ?? '',
                hrefLink: urlFor('/onboarding', { step: 'openstead-service', workspace, service: service.id }),
                type: service.kind,
                logo: resourceLogos[service.kind] ? '/svgs/resources/' + resourceLogos[service.kind] + '.svg' : '',
                typeLabel: typeLabels.get(service.kind) ?? service.kind,
                status: service.displayStatus === 'live' ? 'running' : service.displayStatus,
                fqdn: safeURL(service.url),
                destination: { server: { name: 'Openstead Managed' } },
                tags: [],
            }));
        } else {
            page.environments = environments.map(item => ({
                uuid: item.id,
                name: item.name,
                resourceCount: (byEnvironment.get(item.id) ?? unassigned).length,
                href: projectURL({ environment: item.id }),
                addResourceHref: canEditEnvironment(item) ? newResource(item.id) : '',
                settingsHref: canEditEnvironment(item) ? projectURL({ environment: item.id, settings: 'environment' }) : '',
            }));
        }
        const canvasHref = urlFor('/dashboard/canvas', {
            ...projectParams, from: 'projects', ...(recordId.test(environmentId) && { environment: environmentId }),
        });
        for (const link of page.$el.querySelectorAll('[data-openstead-project-canvas] a')) link.href = canvasHref;
        window.dispatchEvent(new CustomEvent('openstead-project-ready', { detail: {
            project: {
                id: project.id, name: project.name, href: page.projectHref,
                items: data.projects.map(({ id, name }) => ({ id, name, href: urlFor('/projects', { workspace, project: id }) })),
            },
            environment: environment ? {
                id: environment.id, name: environment.name, href: page.environmentHref,
                items: environments.map(({ id, name }) => ({ id, name, href: projectURL({ environment: id }) })),
            } : null,
        } }));
        page.needsLogin = false;
        page.ready = true;
        document.title = `${(environment ?? project).name} | Openstead`;
    }

    const recordPath = () => workspacePath + (viewingEnvironment
        ? '/environments/' + page.environment.id : '/projects/' + projectId);

    page.signIn = form => run(async () => {
        const credentials = Object.fromEntries(new FormData(form));
        form.elements.password.value = '';
        await post('/api/auth/browser/v1/auth/login', credentials);
        await load();
    }, form);

    page.createEnvironment = form => {
        if (page.loading || !page.canEdit) return;
        return run(async () => {
            const { name } = Object.fromEntries(new FormData(form));
            await post(workspacePath + '/environments', { name, projectId });
            window.dispatchEvent(new CustomEvent('close-modal'));
            form.reset();
            await load();
            page.notice = 'Environment created.';
        }, form);
    };

    page.saveSettings = form => {
        if (page.loading || !page.canEdit) return;
        return run(async () => {
            await mutate('PATCH', recordPath(), Object.fromEntries(new FormData(form)));
            await load();
            page.notice = viewingEnvironment ? 'Environment saved.' : 'Project saved.';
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
        }, form);
    };

    return run(load);
}
