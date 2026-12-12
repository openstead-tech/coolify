import { newResourceURL, notify, servicePageURL } from "./openstead-ui.js?v=routes-1";
import { githubPicker } from "./openstead-github-picker.js?v=deploy-flow-1";
import { watchDeployment } from "./openstead-deployment-progress.js?v=observability-1";

import { post, recordId, request } from "./openstead-api.js";

const databases = new Set(["postgres", "mysql", "redis"]);

function options(select, entries, selected) {
    select.replaceChildren(...entries.map(({ id, name }) => new Option(name, id)));
    if (entries.some(({ id }) => id === selected)) select.value = selected;
}

function install(root) {
    const kind = root.dataset.resourceKind;
    const hasSource = !databases.has(kind);
    const signIn = root.querySelector("[data-openstead-managed-login]");
    const create = root.querySelector("[data-openstead-managed-create]");
    const status = root.querySelector("[data-openstead-managed-status]");
    const retry = root.querySelector("[data-openstead-managed-retry]");
    const sourceStep = root.querySelector("[data-openstead-source]");
    const configurationStep = root.querySelector("[data-openstead-configuration]");
    const sourceMarker = root.querySelector('[data-openstead-step="source"]');
    const configMarker = root.querySelector('[data-openstead-step="configuration"]');
    const logMarker = root.querySelector('[data-openstead-step="logs"]');
    const formShell = root.querySelector("[data-openstead-form-shell]");
    const output = root.querySelector("[data-openstead-deploy-output]");
    const heading = root.querySelector("[data-openstead-heading]");
    const continueButton = root.querySelector("[data-openstead-continue]");
    const field = name => create.elements.namedItem(name);
    const draft = create.querySelector('[value="save"]');
    const deploy = create.querySelector('[value="deploy"]');
    let workerOnline = false;
    let buildsAvailable = false;
    let capacity = { canDeploy: true };
    let githubStatus = "";
    const firstHeading = heading.textContent;
    let configuring = !hasSource;
    let overview;
    let loading = false;
    let requestedWorkspace;
    let lastSuggestedName = "";
    const requestKeys = new Map();
    let deploymentStarted = false;
    let vercelProject;
    let vercelCursor;
    let vercelSourceRequest = 0;
    const vercel = name => root.querySelector(`[data-vercel-${name}]`);
    const usesGitHub = source => ["github", "dockerfile", "vercel"].includes(source);
    const hasMatchingRepository = () => field("sourceType").value !== "vercel" || Boolean(vercelProject &&
        github.selection?.fullName.toLowerCase() === vercelProject.repository.toLowerCase());
    const archiveInput = field("archive");
    let uploadedArchive;
    const detectionPanel = root.querySelector("[data-build-detection]");
    const detectionStatus = root.querySelector("[data-build-detection-status]");
    const detectionWarnings = root.querySelector("[data-build-warnings]");
    const rootPicker = root.querySelector("[data-build-root]");
    let detectionRequest = 0;
    let detecting = false;
    let detected;
    let rootRequired = false;
    const githubRoot = root.querySelector("[data-github-picker]");
    const returning = new URLSearchParams(location.search);
    const placementKey = workspace => `openstead:github-placement:${workspace}:${kind}`;
    const github = githubRoot && githubPicker(githubRoot, {
        request, post, kind, onChange: preferences, onSelect: showConfiguration,
        preferredBranch: () => field("sourceType").value === "vercel" ? vercelProject?.branch : null,
        returnTo() {
            const query = new URLSearchParams({ step: "openstead-deploy", resource: kind, source: field("sourceType").value });
            return "/onboarding?" + query;
        },
        beforeConnect(workspace) {
            sessionStorage.setItem(placementKey(workspace), JSON.stringify({
                project: field("project").value, environment: field("environment").value,
            }));
        },
    });
    const sourceType = returning.get("source");
    if (hasSource && [...field("sourceType").options].some(option => option.value === sourceType)) {
        field("sourceType").value = sourceType;
    }
    const returnWorkspace = recordId.test(returning.get("workspace")) ? returning.get("workspace") : "";
    let requestedProject = returning.get("project");
    let requestedEnvironment = returning.get("environment");
    if (returnWorkspace && returning.get("github")) {
        const placement = JSON.parse(sessionStorage.getItem(placementKey(returnWorkspace)) ?? "null");
        sessionStorage.removeItem(placementKey(returnWorkspace));
        requestedProject ??= placement?.project;
        requestedEnvironment ??= placement?.environment;
    }

    function projectLink(workspace, project, environment) {
        const url = new URL("/projects", location.origin);
        url.searchParams.set("workspace", workspace);
        if (project) url.searchParams.set("project", project);
        if (project && environment) url.searchParams.set("environment", environment);
        const link = document.querySelector("[data-openstead-project-link]");
        link.href = url.href;
        link.textContent = project ? "Back to project" : "Back to projects";
    }
    function setActiveStep(step) {
        for (const [label, marker] of [["source", sourceMarker], ["configuration", configMarker], ["logs", logMarker]]) {
            marker.removeAttribute("aria-current");
            marker.setAttribute("aria-disabled", String(label === "logs" ? step !== "logs" : label === "configuration" && step === "source"));
            if (label === step) marker.setAttribute("aria-current", "step");
        }
        if (step !== "logs") (step === "source" ? sourceMarker : configMarker).after(formShell);
    }

    function preferences() {
        const newProject = field("project").value === "new";
        const project = overview?.projects.find(({ id }) => id === field("project").value);
        const environments = project?.environments.filter(env =>
            !env.protected || ["admin", "owner"].includes(overview.workspace.role)) ?? [];
        const pinned = !!project && project.id === requestedProject;
        const environment = field("environment");
        options(environment, environments, environment.value || (pinned ? requestedEnvironment : ""));
        field("project").disabled = pinned;
        environment.disabled = newProject || (pinned && environments.some(({ id }) => id === requestedEnvironment));
        environment.closest("label").hidden = newProject;
        if (overview?.selected) projectLink(overview.selected, project?.id, environment.value);
        const source = field("sourceType")?.value;
        if (hasSource) {
            const builder = field("buildMethod");
            if (source === "dockerfile") builder.value = "dockerfile";
            const method = builder.value || detected?.buildMethod;
            if (vercel("import")) vercel("import").hidden = source !== "vercel";
            root.querySelectorAll("[data-docker-setting]").forEach(label => {
                label.hidden = label.querySelector("input").disabled = source === "image" || method !== "dockerfile";
            });
            githubRoot.hidden = !usesGitHub(source) || (source === "vercel" && !vercelProject);
            root.querySelectorAll("[data-git-setting]").forEach(label => {
                label.hidden = label.querySelector("input,select").disabled = source === "image";
            });
            field("buildMethod").disabled = source === "image" || source === "dockerfile";
            if (kind === "cron") field("startCommand").required = source !== "image";
            root.querySelectorAll("[data-repository]").forEach(node => { node.hidden = source !== "repository"; });
            root.querySelector("[data-image]").hidden = source !== "image";
            field("repository").required = source === "repository";
            field("repository").disabled = field("branch").disabled = source !== "repository";
            field("image").required = source === "image";
            field("image").disabled = source !== "image";
            const archive = field("archive");
            if (archive) {
                archive.disabled = source !== "archive";
                archive.required = source === "archive";
                archive.closest("label").hidden = archive.disabled;
            }
        }
        if (usesGitHub(source) && github.selection && hasMatchingRepository()) {
            const repository = source === "vercel" && vercelProject ? vercelProject.name : github.selection.fullName.split("/").at(-1);
            const suggested = repository.toLowerCase().replace(/[^a-z0-9-]+/g, "-")
                .replace(/^-+|-+$/g, "").slice(0, 63);
            if (suggested !== lastSuggestedName && (!field("name").value || field("name").value === lastSuggestedName)) {
                field("name").value = suggested;
            }
            lastSuggestedName = suggested;
        }
        if (hasSource) {
            continueButton.hidden = usesGitHub(source);
            root.querySelector("[data-openstead-branch]").hidden = !usesGitHub(source);
        }
        draft.disabled = loading || detecting || rootRequired || !!capacity.existingDatabase || (!newProject && !environments.length)
            || (usesGitHub(source) && (!github.source || !hasMatchingRepository()));
        const sourceAvailable = !hasSource || source === "image" || buildsAvailable;
        deploy.disabled = draft.disabled || !workerOnline || !sourceAvailable || !capacity.canDeploy;
        deploy.hidden = !workerOnline || !sourceAvailable || !capacity.canDeploy || !!capacity.existingDatabase;
        if (workerOnline) {
            const canSelectImage = hasSource && Array.from(field("sourceType").options).some(option => option.value === "image");
            const sourceStatus = sourceAvailable ? "" : source === "archive"
                ? "ZIP deployment requires private build storage." + (canSelectImage ? " Choose a container image to deploy now." : "")
                : canSelectImage ? "Source builds are unavailable. Save a draft, or choose a container image to deploy now."
                    : "Source builds are unavailable. You can save a draft and return to deploy it later.";
            const capacityStatus = capacity.existingDatabase
                ? "This workspace already has a free MySQL database. Open it to review or deploy it."
                : capacity.detail;
            status.textContent = [capacityStatus, sourceStatus, githubStatus].filter(Boolean).join(" ");
        }
    }

    function showSource() {
        clearDetection();
        configuring = !hasSource;
        sourceStep.hidden = !hasSource;
        configurationStep.hidden = hasSource;
        heading.textContent = firstHeading;
        setActiveStep(hasSource ? "source" : "configuration");
    }

    function showConfiguration() {
        if (loading || !overview || configuring) return;
        const method = field("sourceType").value;
        for (const input of sourceStep.querySelectorAll("input")) {
            if (!input.disabled && !input.reportValidity()) return;
        }
        if (usesGitHub(method) && (!github.selection || !hasMatchingRepository())) {
            if (method === "vercel" && vercelProject) vercel("status").textContent = "Select " + vercelProject.repository + " from GitHub.";
            return;
        }
        if (method === "archive" && (!archiveInput.files[0]?.name.toLowerCase().endsWith(".zip") || archiveInput.files[0].size > 64 * 1024 ** 2)) {
            notify("Choose one ZIP archive up to 64 MiB.", "danger");
            return;
        }
        const sourceLabel = root.querySelector("[data-openstead-source-label]");
        sourceLabel.textContent = usesGitHub(method) ? github.selection.fullName
            : method === "image" ? field("image").value
                : method === "archive" ? field("archive").files[0].name : field("repository").value;
        root.querySelector("[data-openstead-selected-source]").hidden = false;
        configuring = true;
        sourceStep.hidden = true;
        configurationStep.hidden = false;
        setActiveStep("configuration");
        heading.textContent = kind === "web" ? "Configure application" : firstHeading;
        heading.focus();
        preferences();
        void detectSource();
    }

    function clearDetection() {
        detectionRequest += 1;
        if (detected && field("rootDirectory")?.value === detected.rootDirectory) field("rootDirectory").value = "";
        detected = undefined;
        detecting = rootRequired = false;
        if (!detectionPanel) return;
        detectionPanel.hidden = true;
        detectionWarnings.replaceChildren();
        rootPicker.closest("label").hidden = true;
    }

    async function detectSource(selectedRoot) {
        const method = field("sourceType")?.value;
        if (!configuring || !overview || !(usesGitHub(method) || method === "repository")) return;
        const repository = usesGitHub(method) ? github.selection?.url : field("repository").value.trim();
        if (!repository) return;
        const branch = usesGitHub(method)
            ? github.source?.branch || (method === "vercel" && vercelProject?.branch) || github.selection.defaultBranch
            : field("branch").value.trim();
        const revision = ++detectionRequest;
        detected = undefined;
        detecting = true;
        detectionPanel.hidden = false;
        detectionStatus.textContent = "Detecting the application and build settings…";
        detectionWarnings.replaceChildren();
        detectionWarnings.hidden = true;
        if (selectedRoot === undefined) {
            rootRequired = false;
            rootPicker.closest("label").hidden = true;
        }
        preferences();
        try {
            const result = await post(`/api/v1/workspaces/${overview.selected}/github/detect`, {
                repository, branch, ...(usesGitHub(method) && { connectionId: github.connectionId }),
                ...(selectedRoot !== undefined && { rootDirectory: selectedRoot }),
            });
            if (revision !== detectionRequest) return;
            if (result.requiresSelection) {
                rootRequired = true;
                rootPicker.replaceChildren(new Option("Choose an application directory", ""),
                    ...result.applications.map(({ rootDirectory }) =>
                        new Option(rootDirectory || "Repository root", rootDirectory || ".")));
                rootPicker.closest("label").hidden = false;
                detectionStatus.textContent = "Multiple applications found. Choose a directory to detect its settings.";
                return;
            }
            [detected] = result.applications;
            if (method !== "vercel" || !field("rootDirectory").value || selectedRoot !== undefined) field("rootDirectory").value = detected.rootDirectory;
            detectionStatus.textContent = `${detected.framework} · ${detected.buildMethod === "dockerfile" ? "Dockerfile" : "Railpack"}`;
            const warnings = [...detected.warnings];
            if (detected.suggestedKind === "static" && kind === "web") {
                warnings.push("This project looks like a static site. Choose Static Site if it does not need a server.");
            }
            if (result.truncated) warnings.push("GitHub returned an incomplete file list. Confirm the application directory.");
            for (const warning of warnings) {
                const row = document.createElement("li");
                row.textContent = warning;
                detectionWarnings.append(row);
            }
            detectionWarnings.hidden = !warnings.length;
            rootRequired = false;
        } catch (error) {
            if (revision !== detectionRequest) return;
            detectionStatus.textContent = `Build detection unavailable. Review the advanced settings. ${error.message}`;
            rootRequired = false;
        } finally {
            if (revision === detectionRequest) {
                detecting = false;
                preferences();
            }
        }
    }

    async function overviewFor(workspace = "") {
        requestedWorkspace = workspace;
        showSource();
        signIn.hidden = true;
        create.hidden = true;
        retry.hidden = true;
        status.textContent = "Loading deployment settings…";
        try {
            const query = new URLSearchParams({ mode: "overview", strict: "1" });
            if (workspace) query.set("workspace", workspace);
            if (recordId.test(requestedProject)) query.set("project", requestedProject);
            if (recordId.test(requestedEnvironment)) query.set("environment", requestedEnvironment);
            if (databases.has(kind)) query.set("newResource", kind);
            overview = await request("/api/v1/console?" + query);
            requestedProject = overview.placement?.projectId ?? requestedProject;
            capacity = overview.deploymentCapacity ?? { canDeploy: true };
            const writable = overview.workspaces.filter(({ role }) => role !== "viewer");
            if (!writable.length) {
                status.textContent = "An Openstead workspace with deployment access is required.";
                return;
            }
            if (!writable.some(({ id }) => id === overview.selected)) {
                if (!workspace && !requestedProject && !requestedEnvironment) return overviewFor(writable[0].id);
                status.textContent = "You do not have permission to add resources to this workspace.";
                return;
            }
            if (overview.accessError) throw new Error(overview.accessError);
            projectLink(overview.selected, requestedProject);
            if (requestedProject && !overview.projects.some(({ id }) => id === requestedProject)) {
                status.textContent = "This project is unavailable in the selected workspace.";
                return;
            }
            const project = overview.projects.find(({ id }) => id === requestedProject);
            if (project && requestedEnvironment && !project.environments.some(env => env.id === requestedEnvironment
                && (!env.protected || ["owner", "admin"].includes(overview.workspace.role)))) {
                status.textContent = "This environment is unavailable for resource creation.";
                return;
            }
            options(field("project"), [...overview.projects, { id: "new", name: "Create a project" }], requestedProject || "new");
            field("environment").replaceChildren();
            for (const link of document.querySelectorAll("[data-openstead-resource-link]")) {
                link.href = newResourceURL({ workspace: overview.selected, project: project?.id,
                    environment: project ? requestedEnvironment : undefined });
            }
            options(field("workspace"), writable, overview.selected);
            options(field("region"), overview.catalog.regions.map(region => region.id === "auto"
                ? { ...region, name: "Automatic placement" } : region), "auto");
            if (!overview.catalog.serviceTypes.some(({ id }) => id === kind)) {
                status.textContent = "This deployment type is unavailable in Openstead.";
                return;
            }
            const { capabilities } = await request("/api/v1/catalog");
            workerOnline = capabilities.deployments && capabilities.workerOnline;
            buildsAvailable = capabilities.builds;
            status.textContent = workerOnline ? "" : "Managed deployments are currently unavailable. You can save a draft.";
            const githubResult = overview.selected === returnWorkspace && returning.get("github");
            githubStatus = "";
            if (githubResult === "connected") githubStatus = "GitHub connected.";
            if (githubResult === "cancelled") githubStatus = "GitHub connection cancelled.";
            status.textContent = [status.textContent, githubStatus].filter(Boolean).join(" ");
            const existing = root.querySelector("[data-openstead-existing-database]");
            existing.hidden = !capacity.existingDatabase;
            if (capacity.existingDatabase) {
                existing.href = servicePageURL(capacity.existingDatabase.id);
                existing.textContent = "Open " + capacity.existingDatabase.name;
            }
            if (location.pathname === "/onboarding") {
                history.replaceState(history.state, "", newResourceURL({ resource: kind, source: sourceType,
                    workspace: overview.selected, project: requestedProject, environment: requestedEnvironment }));
            }
            preferences();
            create.hidden = !!capacity.existingDatabase;
            root.querySelector("[data-openstead-workspace]").hidden = writable.length === 1 || !!requestedProject;
            if (github && usesGitHub(field("sourceType").value)) void github.load(overview.selected, overview.workspace.role);
        } catch (failure) {
            if (failure.status !== 401) {
                status.textContent = "Deployment settings could not be loaded.";
                retry.hidden = false;
                throw failure;
            }
            status.textContent = "Sign in to continue.";
            signIn.hidden = false;
        }
    }

    async function run(callback) {
        if (loading) return;
        loading = true;
        root.setAttribute("aria-busy", "true");
        create.inert = signIn.inert = true;
        try {
            await callback();
        } catch (failure) {
            notify(failure.message, "danger");
        } finally {
            loading = false;
            root.removeAttribute("aria-busy");
            create.inert = signIn.inert = false;
            if (!create.hidden && !deploymentStarted) preferences();
        }
    }

    signIn.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(signIn));
        signIn.elements.namedItem("password").value = "";
        void run(async () => {
            await post("/api/auth/browser/v1/auth/login", data);
            await overviewFor(returnWorkspace);
        });
    });
    continueButton.addEventListener("click", showConfiguration);
    root.querySelector("[data-openstead-change-source]").addEventListener("click", () => {
        showSource();
        heading.focus();
    });
    const variableRows = root.querySelector("[data-openstead-variables]");
    const addVariable = root.querySelector("[data-openstead-add-variable]");
    function appendVariable(key = "", value = "") {
        const row = root.querySelector("[data-openstead-variable-template]").content.firstElementChild.cloneNode(true);
        row.querySelector("[data-variable-key]").value = key;
        row.querySelector("[data-variable-value]").value = value;
        variableRows.append(row);
        addVariable.disabled = variableRows.children.length >= 100;
        row.querySelector("[data-variable-remove]").addEventListener("click", () => {
            row.remove();
            addVariable.disabled = false;
            addVariable.focus();
        });
        return row.querySelector("[data-variable-key]");
    }
    addVariable?.addEventListener("click", () => appendVariable().focus());

    async function vercelRequest(path, data, action) {
        const button = vercel(action);
        if (!overview || button.disabled) return;
        const token = vercel("token").value.trim();
        if (!token) {
            vercel("status").textContent = "Enter a Vercel access token.";
            vercel("token").focus();
            return;
        }
        const revision = ++vercelSourceRequest;
        const workspace = overview.selected;
        button.disabled = true;
        vercel("status").textContent = "Reading Vercel project settings…";
        try {
            const result = await post(`/api/v1/workspaces/${workspace}/vercel-import${path}`, {
                token, teamId: vercel("team").value.trim(), ...data,
            });
            if (revision === vercelSourceRequest && overview.selected === workspace) return result;
        } catch (error) {
            if (revision === vercelSourceRequest) vercel("status").textContent = error.message;
        } finally {
            button.disabled = false;
        }
    }

    async function fetchVercelProjects(append = false) {
        const result = await vercelRequest("", append ? { cursor: vercelCursor } : {}, append ? "more" : "fetch");
        if (!result) return;
        const projects = vercel("project");
        if (!append) projects.replaceChildren();
        for (const { id, name, repository } of result.projects) {
            if (![...projects.options].some(option => option.value === id)) projects.add(new Option(`${name} · ${repository}`, id));
        }
        vercelCursor = result.next;
        vercel("more").hidden = !vercelCursor;
        vercel("select").disabled = !projects.options.length;
        vercel("results").hidden = !projects.options.length && !vercelCursor;
        vercel("status").textContent = projects.options.length ? "" : "No GitHub-linked projects on this page.";
    }

    vercel("fetch")?.addEventListener("click", () => void fetchVercelProjects());
    vercel("more")?.addEventListener("click", () => void fetchVercelProjects(true));
    vercel("select")?.addEventListener("click", async () => {
        const project = vercel("project").value;
        if (!project) return;
        const result = await vercelRequest("/project", {
            project, includeProductionVariables: vercel("env").checked,
        }, "select");
        if (!result) return;
        vercelProject = result.project;
        vercel("token").value = "";
        field("rootDirectory").value = result.settings.rootDirectory ?? "";
        field("buildCommand").value = result.settings.buildCommand ?? "";
        variableRows.replaceChildren();
        addVariable.disabled = false;
        for (const { key, value } of result.variables) appendVariable(key, value);
        if (result.variables.length) variableRows.closest("details").open = true;
        const skipped = result.skippedVariables ? ` Add the ${result.skippedVariables} skipped variables manually.` : "";
        vercel("status").textContent = `Select ${result.project.repository} from GitHub.` + skipped;
        const filter = githubRoot.querySelector("[data-github-filter]");
        filter.value = vercelProject.repository;
        filter.dispatchEvent(new Event("input"));
        preferences();
    });

    if (archiveInput) {
        const drop = archiveInput.closest("[data-openstead-drop]");
        drop.addEventListener("dragover", event => {
            event.preventDefault();
            drop.dataset.dragging = "";
        });
        drop.addEventListener("dragleave", () => delete drop.dataset.dragging);
        drop.addEventListener("drop", event => {
            event.preventDefault();
            delete drop.dataset.dragging;
            const files = event.dataTransfer.files;
            if (files.length !== 1 || !files[0].name.toLowerCase().endsWith(".zip")) {
                notify("Choose one ZIP archive.", "danger");
                return;
            }
            archiveInput.files = files;
        });
    }
    create.addEventListener("invalid", event => {
        const details = event.target.closest("details");
        if (details) details.open = true;
    }, true);
    retry.addEventListener("click", () => { void run(() => overviewFor(requestedWorkspace)); });
    field("workspace").addEventListener("change", () => {
        void run(() => overviewFor(field("workspace").value));
    });
    field("name").addEventListener("input", preferences);
    if (hasSource) {
        rootPicker.addEventListener("change", () => {
            if (rootPicker.value) {
                void detectSource(rootPicker.value === "." ? "" : rootPicker.value);
            } else {
                detectionRequest += 1;
                detecting = false;
                detected = undefined;
                rootRequired = true;
                field("rootDirectory").value = "";
                detectionStatus.textContent = "Choose an application directory.";
                detectionWarnings.hidden = true;
                preferences();
            }
        });
        root.querySelector("[data-github-branch]").addEventListener("change", () => void detectSource());
        field("rootDirectory").addEventListener("change", () => void detectSource(field("rootDirectory").value.trim()));
        field("buildMethod").addEventListener("change", preferences);
    }
    for (const name of ["project", "environment"]) field(name).addEventListener("change", preferences);
    field("sourceType")?.addEventListener("change", () => {
        vercelSourceRequest += 1;
        if (field("sourceType").value !== "dockerfile" && field("buildMethod").disabled) field("buildMethod").value = "";
        if (vercelProject) {
            vercelProject = undefined;
            field("rootDirectory").value = "";
            field("buildCommand").value = "";
            variableRows.replaceChildren();
            addVariable.disabled = false;
        }
        if (usesGitHub(field("sourceType").value) && overview) void github.load(overview.selected, overview.workspace.role);
        preferences();
    });
    create.addEventListener("submit", event => {
        event.preventDefault();
        if (deploymentStarted || !configuring || loading || draft.disabled) return;
        const deployNow = event.submitter === deploy;
        if (deployNow && (!workerOnline || (hasSource && field("sourceType").value !== "image" && !buildsAvailable))) return;
        const form = Object.fromEntries(new FormData(create));
        const variables = Array.from(variableRows?.children ?? [], row => ({
            key: row.querySelector("[data-variable-key]").value,
            value: row.querySelector("[data-variable-value]").value,
        }));
        if (usesGitHub(form.sourceType) && (!github.source || !hasMatchingRepository())) return;
        const workspace = "/api/v1/workspaces/" + encodeURIComponent(overview.selected);
        const githubSource = usesGitHub(form.sourceType) ? github.source : null;
        draft.disabled = deploy.disabled = true;

        async function save(collection, payload) {
            const requestPath = workspace + "/" + collection;
            const bytes = new TextEncoder().encode(JSON.stringify([requestPath, payload]));
            const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).join(",");
            if (!requestKeys.has(fingerprint)) requestKeys.set(fingerprint, crypto.randomUUID());
            return post(requestPath, payload, requestKeys.get(fingerprint));
        }

        void run(async () => {
            const name = form.name.trim();
            const projectId = field("project").value;
            const environmentId = field("environment").value;
            const placement = projectId === "new" ? { newProjectName: name } : { projectId, environmentId };
            const configuration = { region: form.region };
            if (kind === "cron") configuration.schedule = form.schedule.trim();
            if (form.port) configuration.port = Number(form.port);
            if (overview.catalog.billingModel === "hobby_pro" && ["web", "static"].includes(kind)
                && overview.catalog.plans.some(({ id }) => id === "free")) configuration.plan = "free";
            for (const key of ["rootDirectory", "buildCommand", "startCommand"]) {
                if (form[key]?.trim()) configuration[key] = form[key].trim();
            }
            if (form.publishDirectory?.trim()) configuration.publishDirectory = form.publishDirectory.trim();
            if (hasSource && form.sourceType !== "image") {
                configuration.buildMethod = form.sourceType === "dockerfile" ? "dockerfile" : form.buildMethod || detected?.buildMethod || "railpack";
                if (!configuration.port && detected?.port && ["web", "private"].includes(kind)) configuration.port = detected.port;
                if (!configuration.publishDirectory && kind === "static" && detected?.suggestedKind === "static") {
                    configuration.publishDirectory = detected.publishDirectory;
                }
                if (configuration.buildMethod === "dockerfile") {
                    configuration.dockerfilePath = form.dockerfilePath?.trim() || detected?.dockerfilePath || "Dockerfile";
                    configuration.dockerContext = form.dockerContext?.trim() || detected?.dockerContext || ".";
                }
            }
            let sourceArchiveToken;
            if (hasSource) {
                if (form.sourceType === "archive") {
                    const file = field("archive").files[0];
                    if (!file || file.size > 64 * 1024 ** 2) throw new Error("Select one ZIP file up to 64 MiB.");
                    if (uploadedArchive?.file !== file || uploadedArchive.workspace !== workspace) {
                        const { csrfToken } = await request("/api/bootstrap");
                        const body = new FormData();
                        body.append("archive", file);
                        const { archive } = await request(workspace + "/source-archives/upload", {
                            method: "POST", body, headers: { "X-CSRFToken": csrfToken },
                            timeout: 60000,
                        });
                        uploadedArchive = { file, workspace, archive };
                    }
                    const { archive } = uploadedArchive;
                    sourceArchiveToken = archive.selectionToken;
                    Object.assign(configuration, { sourceType: "archive", sourceArchiveId: archive.id });
                } else if (form.sourceType === "image") {
                    Object.assign(configuration, { sourceType: "image", image: form.image.trim(), buildMethod: "image" });
                } else {
                    const source = usesGitHub(form.sourceType) ? githubSource
                        : { repository: form.repository.trim(), branch: form.branch.trim() || "main" };
                    Object.assign(configuration, { sourceType: "repository", ...source });
                }
            }
            const { service, deploymentId, deploymentBlocked } = await save("services", {
                ...placement, name, kind, configuration, variables, sourceArchiveToken, deploy: deployNow,
                ...(databases.has(kind) && { saveOnCapacityLimit: true }),
            });
            variableRows?.replaceChildren();
            requestKeys.clear();
            if (!deploymentId) {
                location.assign(servicePageURL(service.id, deploymentBlocked ? { capacity: "full" } : {}));
                return;
            }
            deploymentStarted = true;
            formShell.hidden = true;
            setActiveStep("logs");
            output.hidden = false;
            const releaseURL = servicePageURL(service.id, { tab: "deployments", deployment: deploymentId });
            root.querySelector("[data-openstead-release-link]").href = releaseURL;
            output.setAttribute("tabindex", "-1");
            output.focus();
            history.replaceState(history.state, "", releaseURL);
            watchDeployment(output, { workspaceId: overview.selected, serviceId: service.id, deploymentId, request });
        });
    });
    setActiveStep(hasSource ? "source" : "configuration");
    void run(() => overviewFor(returnWorkspace));
}

const installed = new WeakSet();
function installOnboarding() {
    const page = document.querySelector("[data-openstead-managed]");
    if (!page || installed.has(page)) return;
    installed.add(page);
    install(page);
}

installOnboarding();
document.addEventListener("livewire:navigated", installOnboarding);
