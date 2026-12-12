@php
    $groups = [
        'Applications' => [
            'web' => ['Web service', 'Deploy a full-stack app or API.'],
            'static' => ['Static site', 'Deploy a frontend, documentation, or a static website.'],
            'private' => ['Private service', 'Run an internal application on your private network.'],
        ],
        'Databases' => [
            'postgres' => ['PostgreSQL', 'Create a managed PostgreSQL database.'],
            'mysql' => ['MySQL', 'Create a managed MySQL database.'],
            'redis' => ['Key Value', 'Create a Redis-compatible data store.'],
        ],
        'Jobs and workers' => [
            'worker' => ['Background worker', 'Run a long-lived process for background tasks.'],
            'cron' => ['Cron job', 'Run a command on a recurring schedule.'],
        ],
    ];
    $kinds = array_merge(...array_values($groups));
    $requestedKind = request()->query('resource');
    $kind = is_string($requestedKind) && isset($kinds[$requestedKind])
        ? $requestedKind
        : null;
    $hasSource = in_array($kind, ['web', 'static', 'private', 'worker', 'cron'], true);
    $requestedWorkspace = request()->query('workspace');
    $workspaceQuery = is_string($requestedWorkspace) && \Illuminate\Support\Str::isUuid($requestedWorkspace)
        ? ['workspace' => $requestedWorkspace] : [];
    $requestedProject = request()->query('project');
    $projectQuery = is_string($requestedProject) && \Illuminate\Support\Str::isUuid($requestedProject)
        ? ['project' => $requestedProject] : [];
    $requestedEnvironment = request()->query('environment');
    $environmentQuery = is_string($requestedEnvironment) && \Illuminate\Support\Str::isUuid($requestedEnvironment)
        ? ['environment' => $requestedEnvironment] : [];
    $contextQuery = $environmentQuery ?: ($projectQuery ?: $workspaceQuery);
    $creationUrl = static function (?string $kind = null, ?string $source = null) use ($contextQuery): string {
        $query = ($source ? ['source' => $source] : []) + $contextQuery;
        return '/new'.($kind ? '/'.$kind : '').($query ? '?'.http_build_query($query) : '');
    };
    $deployments = $creationUrl();
    $resourceIcons = [
        'static' => 'static',
        'private' => 'private',
        'postgres' => 'database',
        'mysql' => 'database',
        'redis' => 'key-value',
        'worker' => 'worker',
        'cron' => 'time-back',
    ];
    $sources = [
        ['web', 'GitHub', 'Choose a repository and branch from a connected GitHub account.', 'github', 'sources'],
        ['web', 'ZIP upload', 'Drop an archive containing your application source.', 'archive', 'file-content'],
        ['web', 'Import from Vercel', 'Bring over a project and review its build settings.', 'vercel', 'code'],
        ['web', 'Docker image', 'Deploy a prebuilt image from a container registry.', 'image', 'container-image'],
        ['web', 'Dockerfile', 'Build from a repository using its Dockerfile.', 'dockerfile', 'container-image'],
        ['postgres', 'PostgreSQL', 'Provision a managed PostgreSQL database.', null, 'database'],
        ['mysql', 'MySQL', 'Provision a managed MySQL database.', null, 'database'],
    ];
    $source = request()->query('source');
    $selectedSource = collect($sources)->first(fn ($item) => $item[0] === $kind && $item[3] === $source);
    $sourceLabel = $selectedSource[1] ?? ($kind ? $kinds[$kind][0] : '');
    $steps = ['Deployment source', 'Configure source', $hasSource || !$kind ? 'Build configuration' : 'Database configuration', 'Deployment logs'];
    $sourcePrompt = match ($source) {
        'github', 'dockerfile' => 'Connect a GitHub repository',
        'vercel' => 'Import a Vercel project',
        'archive' => 'Upload application files',
        'image' => 'Choose a container image',
        'repository' => 'Enter a repository URL',
        default => $steps[1],
    };
@endphp

<div class="openstead-deploy">
    <nav aria-label="Deployment navigation">
        <a class="openstead-flow-back" href="{{ route('project.index', $workspaceQuery + $projectQuery + ($projectQuery ? $environmentQuery : [])) }}" data-openstead-project-link><span aria-hidden="true">←</span> {{ $projectQuery ? 'Back to project' : 'Back to projects' }}</a>
    </nav>
    <header class="openstead-deploy-title">
        <h1>New deployment</h1>
        <p class="openstead-flow-meta">Openstead Managed</p>
    </header>
    @if (!$kind)
        <div class="openstead-deploy-stack" aria-label="Deployment steps">
            <section class="openstead-flow-surface">
                <h2 class="openstead-deploy-step" aria-current="step"><span>01</span> {{ $steps[0] }}</h2>
                <div class="openstead-deploy-body space-y-4">
                    <p class="openstead-flow-meta">Choose how to deploy your application or provision a database.</p>
                    <div class="openstead-deploy-grid">
                        @foreach ($sources as [$resource, $label, $description, $method, $icon])
                            <a href="{{ $creationUrl($resource, $method) }}" class="openstead-deploy-source">
                                <x-openstead-icon :name="$icon" class="size-5 shrink-0" />
                                <span><strong>{{ $label }}</strong><small>{{ $description }}</small></span>
                            </a>
                        @endforeach
                    </div>
                    <details class="text-sm">
                        <summary class="cursor-pointer font-medium">More deployment options</summary>
                        <div class="openstead-deploy-grid mt-3">
                            <a href="{{ $creationUrl('web', 'repository') }}" class="openstead-deploy-source">
                                <x-openstead-icon name="code" class="size-5 shrink-0" />
                                <span><strong>Public Git URL</strong><small>Deploy a public GitHub repository by URL.</small></span>
                            </a>
                            @foreach (['static', 'private', 'worker', 'cron', 'redis'] as $id)
                                <a href="{{ $creationUrl($id) }}" class="openstead-deploy-source">
                                    <x-openstead-icon :name="$resourceIcons[$id]" class="size-5 shrink-0" />
                                    <span><strong>{{ $kinds[$id][0] }}</strong><small>{{ $kinds[$id][1] }}</small></span>
                                </a>
                            @endforeach
                        </div>
                    </details>
                </div>
            </section>
            @foreach (array_slice($steps, 1, null, true) as $index => $step)
                <div class="openstead-flow-surface openstead-deploy-step" aria-disabled="true"><span>0{{ $index + 1 }}</span> {{ $step }}</div>
            @endforeach
        </div>
    @else
        <section class="openstead-deploy-stack" data-openstead-managed data-resource-kind="{{ $kind }}" wire:ignore aria-label="Deployment steps">
            <a class="openstead-flow-surface openstead-deploy-step" href="{{ $deployments }}" data-openstead-resource-link>
                <span>01</span> {{ $steps[0] }}
                <small>{{ $sourceLabel }}</small>
            </a>
            <h2 class="openstead-flow-surface openstead-deploy-step" data-openstead-step="source" aria-current="step"><span>02</span> {{ $sourcePrompt }}</h2>
            <div class="openstead-flow-surface openstead-deploy-body" data-openstead-form-shell>
                <h2 data-openstead-heading tabindex="-1" class="mb-2 font-semibold">{{ $sourceLabel }}</h2>
                <p data-openstead-managed-status role="status" class="openstead-flow-notice"></p>
                <a data-openstead-existing-database class="button mt-3" hidden></a>
                <button data-openstead-managed-retry type="button" class="button mt-3" hidden>Retry loading</button>
                <form data-openstead-managed-login class="mt-4 space-y-3" hidden>
                    <label class="block">Openstead email<input class="input w-full" name="email" type="email" autocomplete="username" required></label>
                    <label class="block">Password<input class="input w-full" name="password" type="password" autocomplete="current-password" required></label>
                    <button class="button button-highlighted" type="submit">Sign in to Openstead</button>
                </form>
                <form data-openstead-managed-create class="mt-4 space-y-4" hidden>
                    <div data-openstead-source class="space-y-4">
                        @if ($hasSource)
                            <fieldset class="space-y-2">
                                <label class="block">
                                    Source type
                                    <select class="input w-full" name="sourceType">
                                        <option value="github">Import from GitHub</option>
                                        <option value="repository">Public Git URL</option>
                                        @if ($kind === 'web')
                                            <option value="vercel">Vercel project</option>
                                            <option value="dockerfile">Dockerfile from GitHub</option>
                                        @endif
                                    @if (in_array($kind, ['web', 'static'], true))
                                        <option value="archive">Source archive</option>
                                    @endif
                                        @if ($kind !== 'static')
                                            <option value="image">Container image</option>
                                        @endif
                                    </select>
                                </label>
                                @if ($kind === 'web')
                                    <div data-vercel-import hidden class="space-y-3">
                                        <label class="block">Vercel access token
                                            <input data-vercel-token class="input w-full" type="password" autocomplete="off" maxlength="512">
                                        </label>
                                        <label class="block">Vercel team ID <span class="openstead-flow-meta">Optional</span>
                                            <input data-vercel-team class="input w-full" placeholder="team_…" maxlength="128">
                                        </label>
                                        <button type="button" class="button" data-vercel-fetch>Fetch projects</button>
                                        <a href="https://vercel.com/account/tokens" target="_blank" rel="noopener noreferrer" class="openstead-flow-link text-sm">Get a Vercel token</a>
                                        <p data-vercel-status class="openstead-flow-meta" role="status"></p>
                                        <div data-vercel-results hidden class="space-y-2">
                                            <label class="block">Vercel project <select data-vercel-project class="input w-full"></select></label>
                                            <label class="flex items-center gap-2"><input data-vercel-env type="checkbox"> Import readable production environment variables</label>
                                            <button type="button" class="button" data-vercel-select>Use project</button>
                                            <button type="button" class="button" data-vercel-more hidden>More projects</button>
                                        </div>
                                    </div>
                                @endif
                                <div data-github-picker class="space-y-2">
                                    <p data-github-status role="status" class="text-sm text-neutral-500 dark:text-fg-dim"></p>
                                    <button type="button" class="button" data-github-connect hidden>Connect GitHub</button>
                                    <div data-github-installations class="flex flex-wrap items-end gap-2" hidden>
                                        <label class="block">GitHub installation<select class="input w-full" data-github-installation></select></label>
                                        <button type="button" class="button" data-github-bind>Use installation</button>
                                    </div>
                                    <div data-github-repositories class="space-y-2" hidden>
                                        <label class="block" data-github-account-field>GitHub account<select class="input w-full" data-github-account></select></label>
                                        <select data-github-repository hidden aria-label="Selected repository"></select>
                                        <label class="block">Filter repositories on this page<input type="search" class="input w-full" data-github-filter></label>
                                        <ul class="divide-y divide-neutral-200 rounded-lg border border-neutral-200 dark:divide-white/10 dark:border-white/10" data-github-list></ul>
                                        <p data-github-empty hidden class="text-sm">No repositories match this filter.</p>
                                        <div class="flex flex-wrap items-center gap-2" data-github-pagination hidden>
                                            <button type="button" class="button" data-github-previous>Previous repositories</button>
                                            <button type="button" class="button" data-github-next>More repositories</button>
                                        </div>
                                    </div>
                                </div>
                                <label class="block" data-repository hidden>Repository URL<input class="input w-full" name="repository" type="url"></label>
                                <label class="block" data-repository hidden>Branch<input class="input w-full" name="branch" value="main"></label>
                                @if (in_array($kind, ['web', 'static'], true))
                                    <label class="openstead-deploy-drop" hidden data-openstead-drop>
                                        <strong>Drop your application ZIP here</strong>
                                        <small>Choose one archive up to 64 MiB.</small>
                                        <input class="input w-full" name="archive" type="file" accept=".zip" disabled>
                                    </label>
                                @endif
                                <label class="block" data-image hidden>Container image<input class="input w-full" name="image" placeholder="nginx:alpine"></label>
                            </fieldset>
                        @endif
                        <button type="button" class="button button-highlighted" data-openstead-continue>Continue</button>
                    </div>
                    <div data-openstead-configuration class="space-y-4" hidden>
                        <div class="flex flex-wrap items-center justify-between gap-2" data-openstead-selected-source hidden>
                            <p data-openstead-source-label class="break-all text-sm"></p>
                            <button type="button" class="button" data-openstead-change-source>Change source</button>
                        </div>
                        @if ($hasSource)
                            <div data-build-detection class="space-y-2" hidden>
                                <p class="text-sm" data-build-detection-status role="status"></p>
                                <label class="block" data-build-roots hidden>Application directory
                                    <select class="input w-full" data-build-root></select>
                                </label>
                                <ul class="list-disc space-y-1 pl-5 text-sm text-neutral-500 dark:text-fg-dim" data-build-warnings hidden></ul>
                            </div>
                            <div data-openstead-branch hidden class="space-y-2">
                                <label class="block">Branch<select class="input w-full" data-github-branch></select></label>
                                <button type="button" class="button" data-github-more-branches hidden>More branches</button>
                            </div>
                        @endif
                                @if ($kind === 'cron')
                                    <label class="block" data-git-setting>Start command<input class="input w-full" name="startCommand" placeholder="npm run scheduled-task"></label>
                                @endif
                        <fieldset class="space-y-3 border-t border-neutral-200 pt-3 dark:border-white/[0.08]">
                            <legend class="font-semibold">Deployment details</legend>
                            <label class="block">
                                Service name
                                <input class="input w-full" name="name" pattern="[a-z0-9][a-z0-9\-]*" maxlength="63"
                                    title="Use lowercase letters, numbers, and hyphens." required>
                            </label>
                            @if ($kind === 'cron')
                                <label class="block">Schedule (cron)<input class="input w-full" name="schedule" value="0 * * * *" required></label>
                            @endif
                        </fieldset>
                        @if ($hasSource)
                            <details class="rounded-lg border border-neutral-200 p-3 dark:border-white/10">
                                <summary class="cursor-pointer font-semibold">Environment variables</summary>
                                <div data-openstead-variables class="my-3 space-y-2"></div>
                                <template data-openstead-variable-template>
                                    <div class="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                                        <label>Key<input class="input w-full" data-variable-key pattern="[A-Za-z_][A-Za-z0-9_]*" maxlength="128" required></label>
                                        <label>Value<input class="input w-full" data-variable-value type="password" autocomplete="off"></label>
                                        <button type="button" class="button self-end" data-variable-remove>Remove</button>
                                    </div>
                                </template>
                                <button type="button" class="button" data-openstead-add-variable>Add variable</button>
                            </details>
                        @endif
                        <details data-openstead-advanced class="space-y-3 rounded-lg border border-neutral-200 p-3 dark:border-white/10">
                            <summary class="cursor-pointer font-semibold">Advanced settings</summary>
                            <div class="grid gap-3 sm:grid-cols-3">
                                <label data-openstead-workspace>Workspace<select class="input w-full" name="workspace" required></select></label>
                                <label>Project<select class="input w-full" name="project" required></select></label>
                                <label>Environment<select class="input w-full" name="environment" required></select></label>
                            </div>

                            <label class="block">Region<select class="input w-full" name="region" required></select></label>
                            @if ($hasSource)
                                <label class="block" data-git-setting>Root directory<input class="input w-full" name="rootDirectory" placeholder="Repository root"></label>
                                <label class="block" data-git-setting>Builder<select class="input w-full" name="buildMethod">
                                    <option value="">Automatic</option><option value="railpack">Railpack</option><option value="dockerfile">Dockerfile</option>
                                </select></label>
                                <label class="block" data-docker-setting hidden>Dockerfile path<input class="input w-full" name="dockerfilePath" placeholder="Dockerfile"></label>
                                <label class="block" data-docker-setting hidden>Docker build context<input class="input w-full" name="dockerContext" placeholder="."></label>
                                <label class="block" data-git-setting>Build command<input class="input w-full" name="buildCommand" placeholder="Use the detected build command"></label>
                                @if (in_array($kind, ['web', 'private', 'worker'], true))
                                    <label class="block" data-git-setting>Start command<input class="input w-full" name="startCommand" placeholder="Use the detected start command"></label>
                                @endif
                                @if ($kind === 'static')
                                    <label class="block">Publish directory<input class="input w-full" name="publishDirectory" placeholder="dist"></label>
                                @elseif (in_array($kind, ['web', 'private'], true))
                                    <label class="block">Application port<input class="input w-full" name="port" type="number" min="1" max="65535" placeholder="8000"></label>
                                @endif
                            @endif
                        </details>
                        <div class="flex flex-wrap gap-2">
                            <button class="button button-highlighted" type="submit" name="intent" value="deploy" hidden>Deploy</button>
                            <button class="button" type="submit" name="intent" value="save">Save draft</button>
                        </div>
                    </div>
                </form>
            </div>
            <div class="openstead-flow-surface openstead-deploy-step" data-openstead-step="configuration" aria-disabled="true"><span>03</span> {{ $steps[2] }}</div>
            <div class="openstead-flow-surface openstead-deploy-step" data-openstead-step="logs" aria-disabled="true"><span>04</span> {{ $steps[3] }}</div>
            <section data-openstead-deploy-output class="openstead-flow-surface openstead-deploy-body space-y-4" hidden aria-label="Deployment logs">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <p data-deployment-state role="status" class="openstead-release-state">Queued</p>
                    <a data-openstead-release-link class="button">Open release</a>
                    <a data-deployment-open class="button button-highlighted" target="_blank" rel="noopener noreferrer" hidden>Open app</a>
                </div>
                <dl data-deployment-metadata class="openstead-release-metadata"></dl>
                <ol data-deployment-steps aria-label="Deployment stages" class="openstead-release-stages" hidden></ol>
                <p data-deployment-detail class="openstead-release-detail"></p>
                <div data-deployment-logs></div>
                <p data-deployment-refresh-error role="status" class="text-sm text-error"></p>
                <button data-deployment-retry type="button" class="button" hidden>Retry status</button>
            </section>
        </section>
    @endif
</div>
