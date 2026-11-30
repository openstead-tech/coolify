import { recordId, request } from '../../../../public/js/openstead-api.js';
import { safeURL } from '../../../../public/js/openstead-ui.js';

const listURL = (workspace, project) => '/projects?' + new URLSearchParams({
  workspace, ...(project && { project }),
});

const serviceURL = (workspace, service, tab, deployment) => '/onboarding?' + new URLSearchParams({
  step: 'openstead-service', workspace, service, ...(tab && { tab }), ...(deployment && { deployment }),
});

const activeDeployments = new Set(['queued', 'preparing', 'cloning', 'building', 'predeploy', 'deploying', 'checking']);
const resourceTypes = { web: 'application', static: 'application', postgres: 'database', mysql: 'database', redis: 'database' };

export async function loadOpensteadCanvas(params) {
  const url = new URLSearchParams({ mode: 'overview', strict: '1' });
  const workspaceParam = params.get('workspace');
  if (recordId.test(workspaceParam)) url.set('workspace', workspaceParam);
  const overview = await request('/api/v1/console?' + url);
  if (overview.accessError) throw new Error(overview.accessError);
  if (!overview.workspace) throw new Error('Create or join an Openstead workspace to open its canvas.');

  const workspace = overview.workspace.id;
  const { nodes, edges } = await request('/api/v1/workspaces/' + workspace + '/canvas');
  const projects = new Map(overview.projects.map(project => [project.id, project]));
  const zones = overview.projects.map(project => ({
    id: project.id, name: project.name, icon: 'projects', link: listURL(workspace, project.id),
  }));
  if (nodes.some(service => !projects.has(service.projectId))) {
    zones.push({ id: 'unassigned', name: 'Unassigned services', icon: 'projects', link: listURL(workspace) });
  }

  const cards = nodes.map(service => {
    const project = projects.get(service.projectId);
    const environment = project?.environments.find(item => item.id === service.environmentId);
    const deploying = activeDeployments.has(service.displayStatus);
    const publicURL = safeURL(service.url);
    return {
      id: service.id,
      name: service.name,
      type: resourceTypes[service.kind] || 'service',
      subtype: service.kind === 'postgres' ? 'postgresql' : service.kind,
      subtitle: overview.catalog.serviceTypes.find(item => item.id === service.kind)?.name,
      zone: project?.id || 'unassigned',
      project: project ? { uuid: project.id, name: project.name } : null,
      environment: environment ? { uuid: environment.id, name: environment.name } : null,
      context: environment?.name,
      context_link: project && listURL(workspace, project.id),
      link: serviceURL(workspace, service.id),
      status: service.displayStatus === 'live' ? 'running' : service.displayStatus,
      urls: publicURL ? [publicURL] : [],
      deployment: deploying && service.deploymentId ? {
        status: service.displayStatus === 'queued' ? 'queued' : 'in_progress',
        link: serviceURL(workspace, service.id, 'deployments', service.deploymentId),
      } : null,
    };
  });

  return {
    title: overview.workspace.name,
    title_link: listURL(workspace),
    layout: 'server',
    can_edit: false,
    zones,
    nodes: cards,
    links: edges.filter(edge => edge.kind === 'reference').map(({ id, source, target }) => ({ id, source, target })),
  };
}
