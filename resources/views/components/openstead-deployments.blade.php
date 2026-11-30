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
    $contextQuery = $workspaceQuery + $projectQuery + $environmentQuery;
    $deployments = route('onboarding', ['step' => 'openstead-deploy'] + $contextQuery);
    $applicationSources = [
        ['Public Repository', 'Deploy a public Git repository.', 'repository', 'sources'],
        ['Private Repository (GitHub App)', 'Import a repository from your connected GitHub account.', 'github', 'sources'],
        ['Docker Image', 'Deploy an existing container image.', 'image', 'layers'],
    ];
@endphp

<div class="application-settings-form w-full">
    <nav aria-label="Deployment navigation" class="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <a class="button" href="{{ route('project.index', $workspaceQuery + $projectQuery) }}" data-openstead-project-link>Back to project</a>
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
                        <x-reicon name="search" class="pointer-events-none absolute top-2.5 left-2.5 size-4 text-neutral-400" />
                        <input x-model="search" type="search" class="input w-full pl-8!" placeholder="Search resources">
                    </label>
                    <div class="view-toggle">
                        <button type="button" class="button" :aria-pressed="grid" @click="grid = true">Grid</button>
                        <button type="button" class="button" :aria-pressed="!grid" @click="grid = false">List</button>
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
                            $items[] = [$id, $name, $description, null, $label === 'Databases' ? 'database' : 'layers'];
                        }
                    }
                    $searchItems = array_map(fn ($item) => strtolower($item[1].' '.$item[2]), $items);
                @endphp
                <x-application.settings-section :title="$label" flush>
                    <div class="grid gap-3 p-4" :class="grid ? 'sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1'">
                        @foreach ($items as [$id, $name, $description, $source, $icon])
                            <a x-show="@js(strtolower($name.' '.$description)).includes(search.trim().toLowerCase())"
                                class="flex items-start gap-3 rounded-lg border border-neutral-200 p-3 hover:border-coollabs dark:border-white/10"
                                href="{{ route('onboarding', ['step' => 'openstead-deploy', 'resource' => $id] + ($source ? ['source' => $source] : []) + $contextQuery) }}">
                                <x-reicon :name="$icon" class="mt-0.5 size-4 shrink-0" />
                                <span>
                                    <span class="block text-sm font-semibold">{{ $name }}</span>
                                    <span class="mt-1 block text-sm text-neutral-500 dark:text-fg-dim">{{ $description }}</span>
                                </span>
                            </a>
                        @endforeach
                        <p x-show="search.trim() && !@js($searchItems).some(text => text.includes(search.trim().toLowerCase()))" class="text-sm text-neutral-500">No matching resources.</p>
                    </div>
                </x-application.settings-section>
            @endforeach
        </div>
    @else
        <section class="application-settings-section" data-openstead-managed data-resource-kind="{{ $kind }}" wire:ignore>
            <div class="application-settings-section-header">
                <div>
                    <h1 data-openstead-heading tabindex="-1">{{ $kind === 'web' ? 'New application' : 'New '.$kinds[$kind][0] }}</h1>
                    <p>Openstead Managed</p>
                </div>
            </div>
            <div class="application-settings-section-body">
                <p data-openstead-managed-status role="status" class="text-sm"></p>
                <dl data-openstead-service-summary class="mt-4 grid gap-3 rounded-lg border border-neutral-200 p-3 sm:grid-cols-2 dark:border-white/10" hidden>
                    <div><dt class="text-sm text-neutral-500">Destination</dt><dd>Openstead Managed</dd></div>
                    <div><dt class="text-sm text-neutral-500">Status</dt><dd data-service-summary-status></dd></div>
                    <div data-service-summary-source-row hidden><dt class="text-sm text-neutral-500">Source</dt><dd data-service-summary-source class="break-all"></dd></div>
                    <div data-service-summary-branch-row hidden><dt class="text-sm text-neutral-500">Branch</dt><dd data-service-summary-branch></dd></div>
                </dl>
                <button data-openstead-managed-retry type="button" class="button mt-3" hidden>Retry loading</button>
                <form data-openstead-managed-login class="mt-4 space-y-3" hidden>
                    <label class="block">Openstead email<input class="input w-full" name="email" type="email" autocomplete="username" required></label>
                    <label class="block">Password<input class="input w-full" name="password" type="password" autocomplete="current-password" required></label>
                    <button class="button button-highlighted" type="submit">Sign in to Openstead</button>
                </form>
                <form data-openstead-managed-create class="mt-4 space-y-4" hidden>
                    <div class="grid gap-3 sm:grid-cols-3">
                        <label data-openstead-workspace>Workspace<select class="input w-full" name="workspace" required></select></label>
                        <label>Project<select class="input w-full" name="project" required></select></label>
                        <label>Environment<select class="input w-full" name="environment" required></select></label>
                    </div>
                    <div data-openstead-source class="space-y-4">
                        @if ($hasSource)
                            <fieldset class="space-y-2">
                                <div data-github-picker class="space-y-2">
                                    <p data-github-status role="status" class="text-sm text-neutral-500 dark:text-fg-dim"></p>
                                    <button type="button" class="button" data-github-connect hidden>Connect GitHub</button>
                                    <div data-github-repositories class="space-y-2" hidden>
                                        <label class="block">GitHub account<select class="input w-full" data-github-account></select></label>
                                        <select data-github-repository hidden aria-label="Selected repository"></select>
                                        <label class="block">Filter repositories on this page<input type="search" class="input w-full" data-github-filter></label>
                                        <ul class="divide-y divide-neutral-200 rounded-lg border border-neutral-200 dark:divide-white/10 dark:border-white/10" data-github-list></ul>
                                        <p data-github-empty hidden class="text-sm">No repositories match this filter.</p>
                                        <div class="flex items-center gap-2" data-github-pagination hidden>
                                            <button type="button" class="button" data-github-previous>Previous repositories</button>
                                            <button type="button" class="button" data-github-next>More repositories</button>
                                        </div>
                                    </div>
                                </div>
                                <details data-openstead-other-sources class="space-y-2">
                                    <summary class="cursor-pointer text-sm font-semibold">Source type</summary>
                                    <label class="block">
                                        Source
                                        <select class="input w-full" name="sourceType">
                                            <option value="github">Import from GitHub</option>
                                            <option value="repository">Public Git URL</option>
                                            @if ($kind !== 'static')
                                                <option value="image">Container image</option>
                                            @endif
                                        </select>
                                    </label>
                                    <label class="block" data-repository hidden>Repository URL<input class="input w-full" name="repository" type="url"></label>
                                    <label class="block" data-repository hidden>Branch<input class="input w-full" name="branch" value="main"></label>
                                    <label class="block" data-image hidden>Container image<input class="input w-full" name="image" placeholder="nginx:alpine"></label>
                                </details>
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
                            <label class="block">Region<select class="input w-full" name="region" required></select></label>
                            @if ($kind === 'web')
                                <label class="block" data-openstead-capacity hidden>Runtime size<select class="input w-full" name="plan" disabled></select></label>
                            @endif
                            @if ($hasSource)
                                <label class="block" data-git-setting>Root directory<input class="input w-full" name="rootDirectory" placeholder="Repository root"></label>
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
                        <p data-openstead-price role="status" class="text-sm"></p>
                        <div class="flex flex-wrap gap-2">
                            <button class="button button-highlighted" type="submit" name="intent" value="save">Create resource</button>
                        </div>
                    </div>
                </form>
                <p data-openstead-managed-error role="alert" tabindex="-1" class="mt-3 text-sm text-error" hidden></p>
                <button data-openstead-deploy-draft class="button button-highlighted mt-3" type="button" hidden>Deploy</button>
                <section data-openstead-deployment-progress class="mt-4 space-y-3" aria-labelledby="openstead-deployment-heading" hidden>
                    <h2 id="openstead-deployment-heading" tabindex="-1" class="text-base font-semibold">Deployment progress</h2>
                    <p data-deployment-state role="status" class="text-sm font-semibold">Loading deployment…</p>
                    <p data-deployment-detail class="text-sm"></p>
                    <h3 id="openstead-deployment-logs-heading" class="text-sm font-semibold">Deployment logs</h3>
                    <pre data-deployment-logs tabindex="0" aria-labelledby="openstead-deployment-logs-heading" class="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/[0.08]">No logs yet.</pre>
                    <p data-deployment-refresh-error role="status" class="text-sm text-error"></p>
                    <button data-deployment-retry type="button" class="button" hidden>Retry status</button>
                    <a data-deployment-open class="button button-highlighted" target="_blank" rel="noopener noreferrer" hidden>Open app</a>
                </section>
                <a data-openstead-managed-finished data-openstead-resource-link class="button mt-3" href="{{ $deployments }}" hidden>Create another resource</a>
            </div>
        </section>
    @endif
</div>
