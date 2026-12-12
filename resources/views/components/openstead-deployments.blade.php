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
    $searchableResources = [];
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
    $applicationSources = [
        ['Public Repository', 'Deploy a public Git repository.', 'repository', 'code'],
        ['Private Repository (GitHub App)', 'Import a repository from your connected GitHub account.', 'github', 'sources'],
        ['Docker Image', 'Deploy an existing container image.', 'image', 'container-image'],
        ['Source Archive', 'Upload a ZIP with your application files.', 'archive', 'file-content'],
    ];
@endphp

<div class="application-settings-form w-full">
    <nav aria-label="Deployment navigation" class="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <a class="button" href="{{ route('project.index', $workspaceQuery + $projectQuery + ($projectQuery ? $environmentQuery : [])) }}" data-openstead-project-link>{{ $projectQuery ? 'Back to project' : 'Back to projects' }}</a>
        @if ($kind)
            <a class="button" href="{{ $deployments }}" data-openstead-resource-link>Choose a resource</a>
        @endif
    </nav>
    @if (!$kind)
        <div x-data="{ search: '', grid: true }" class="space-y-6">
            <x-application.settings-section title="Choose a resource" flush>
                <div class="flex flex-wrap items-center justify-between gap-3 p-4">
                    <label class="relative block w-full sm:max-w-sm">
                        <span class="sr-only">Search resources</span>
                        <x-openstead-icon name="search" class="pointer-events-none absolute top-2.5 left-2.5 size-4 text-neutral-400" />
                        <input x-model="search" type="search" class="input w-full pl-8!" placeholder="Search resources">
                    </label>
                    <div class="view-toggle hidden! sm:flex!">
                        <button type="button" :class="{ 'is-selected': grid }" :aria-pressed="grid" @click="grid = true">Grid</button>
                        <button type="button" :class="{ 'is-selected': !grid }" :aria-pressed="!grid" @click="grid = false">List</button>
                    </div>
                </div>
            </x-application.settings-section>
            @foreach ($groups as $label => $resources)
                @php
                    $items = [];
                    foreach ($resources as $id => [$name, $description]) {
                        if ($id === 'web') {
                            foreach ($applicationSources as [$optionName, $optionDescription, $source, $icon]) {
                                $items[] = [$id, $optionName, $optionDescription, $source, $icon];
                            }
                        } else {
                            $items[] = [$id, $name, $description, null, $resourceIcons[$id]];
                        }
                    }
                    $searchItems = array_map(fn ($item) => mb_strtolower($kinds[$item[0]][0].' '.$item[1].' '.$item[2]), $items);
                    array_push($searchableResources, ...$searchItems);
                @endphp
                <div x-show="!search.trim() || @js($searchItems).some(text => text.includes(search.trim().toLowerCase()))">
                    <x-application.settings-section :title="$label" flush>
                        <div class="grid gap-3 p-4" :class="grid ? 'sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1'">
                            @foreach ($items as $index => [$id, $name, $description, $source, $icon])
                                <a x-show="@js($searchItems[$index]).includes(search.trim().toLowerCase())"
                                    class="flex items-start gap-3 rounded-lg border border-neutral-200 p-3 hover:border-coollabs dark:border-white/10"
                                    href="{{ $creationUrl($id, $source) }}">
                                    <x-openstead-icon :name="$icon" class="mt-0.5 size-4 shrink-0" />
                                    <span>
                                        <span class="block text-sm font-semibold">{{ $name }}</span>
                                        <span class="mt-1 block text-sm text-neutral-500 dark:text-fg-dim">{{ $description }}</span>
                                    </span>
                                </a>
                            @endforeach
                        </div>
                    </x-application.settings-section>
                </div>
            @endforeach
            <p x-cloak x-show="search.trim() && !@js($searchableResources).some(text => text.includes(search.trim().toLowerCase()))"
                role="status" class="px-4 text-sm text-neutral-500 dark:text-fg-dim">No resources match your search.</p>
        </div>
    @else
        <section class="application-settings-section" data-openstead-managed data-resource-kind="{{ $kind }}" wire:ignore>
            <div class="openstead-flow-header">
                <div class="min-w-0">
                    <h1 data-openstead-heading tabindex="-1">{{ $kind === 'web' ? 'New application' : 'New '.$kinds[$kind][0] }}</h1>
                    <p class="openstead-flow-meta">Openstead Managed</p>
                </div>
                @if ($hasSource)
                    <ol class="openstead-flow-steps" aria-label="Deployment setup">
                        <li data-openstead-step="source" aria-current="step">Source</li>
                        <li data-openstead-step="configuration">Configure</li>
                    </ol>
                @endif
            </div>
            <div class="application-settings-section-body">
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
                                    @if (in_array($kind, ['web', 'static'], true))
                                        <option value="archive">Source archive</option>
                                    @endif
                                        @if ($kind !== 'static')
                                            <option value="image">Container image</option>
                                        @endif
                                    </select>
                                </label>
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
                                    <label class="block" hidden>Source ZIP<input class="input w-full" name="archive" type="file" accept=".zip" disabled></label>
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
        </section>
    @endif
</div>
