import { recordId, request } from "./openstead-api.js";

const types = { web: "application", static: "application", postgres: "database", mysql: "database", redis: "database" };

export async function searchItems() {
    const query = new URLSearchParams({ mode: "overview", strict: "1" });
    const workspace = new URLSearchParams(location.search).get("workspace");
    if (recordId.test(workspace)) query.set("workspace", workspace);
    const overview = await request("/api/v1/console?" + query);
    if (overview.accessError) throw new Error(overview.accessError);
    if (!overview.selected) return [];

    const scope = { workspace: overview.selected };
    const href = (path, params) => path + "?" + new URLSearchParams({ ...scope, ...params });
    const projects = new Map(overview.projects.map(project => [project.id, project]));
    const kinds = new Map(overview.catalog.serviceTypes.map(kind => [kind.id, kind.name]));
    const items = [];
    for (const project of projects.values()) {
        items.push({
            name: project.name, type: "project", description: project.description,
            search_text: `${project.name} ${project.description || ""}`,
            link: href("/projects", { project: project.id }),
        });
        for (const environment of project.environments) {
            items.push({
                name: environment.name, type: "environment", description: project.name,
                search_text: `${project.name} ${environment.name}`,
                link: href("/projects", { project: project.id, environment: environment.id }),
            });
        }
    }
    for (const service of overview.services) {
        const project = projects.get(service.projectId);
        const environment = project?.environments.find(item => item.id === service.environmentId);
        const kind = kinds.get(service.kind) ?? service.kind;
        items.push({
            name: service.name, type: types[service.kind] || "service", subtype: kind,
            project: project?.name, environment: environment?.name,
            search_text: [service.name, kind, project?.name, environment?.name].filter(Boolean).join(" "),
            link: href("/onboarding", { step: "openstead-service", service: service.id }),
        });
    }
    return items;
}
