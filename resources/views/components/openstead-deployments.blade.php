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
    $kind = is_string($requestedKind) && isset($kinds[$requestedKind]) ? $requestedKind : null;
    $deployments = route('onboarding', ['step' => 'openstead-deploy']);
@endphp

<div class="application-settings-form w-full max-w-3xl">
    <nav aria-label="Deployment navigation" class="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <a class="button" href="{{ route('dashboard') }}">Dashboard</a>
        @if ($kind)
            <a class="button" href="{{ $deployments }}">Deployment types</a>
        @else
            @can('create', App\Models\Server::class)
                <a class="button" href="{{ route('server.create') }}">Connect your own server</a>
            @endcan
        @endif
    </nav>
    @if (!$kind)
        <div class="mb-6">
            <h1>New deployment</h1>
            <p class="mt-1 text-sm text-neutral-500 dark:text-fg-dim">Choose what to deploy on Openstead Managed.</p>
        </div>
        <div class="space-y-6">
            @foreach ($groups as $label => $resources)
                <section aria-label="{{ $label }}">
                    <h2 class="mb-3 text-base font-semibold">{{ $label }}</h2>
                    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        @foreach ($resources as $id => [$name, $description])
                            <a class="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm transition-colors hover:border-coollabs dark:border-white/[0.08] dark:bg-panel"
                                href="{{ route('onboarding', ['step' => 'openstead-deploy', 'resource' => $id]) }}">
                                <span class="block text-sm font-semibold">{{ $name }}</span>
                                <span class="mt-1 block text-sm text-neutral-500 dark:text-fg-dim">{{ $description }}</span>
                            </a>
                        @endforeach
                    </div>
                </section>
            @endforeach
        </div>
    @else
        <section class="application-settings-section" data-openstead-managed data-resource-kind="{{ $kind }}" wire:ignore>
            <div class="application-settings-section-header">
                <div>
                    <h1>{{ $kinds[$kind][0] }}</h1>
                    <p>{{ $kinds[$kind][1] }}</p>
                </div>
            </div>
            <div class="application-settings-section-body">
                <p data-openstead-managed-status role="status" class="text-sm"></p>
                <button data-openstead-managed-retry type="button" class="button mt-3" hidden>Retry loading</button>
                <form data-openstead-managed-login class="mt-4 space-y-3" hidden>
                    <label class="block">Openstead email<input class="input w-full" name="email" type="email" autocomplete="username" required></label>
                    <label class="block">Password<input class="input w-full" name="password" type="password" autocomplete="current-password" required></label>
                    <button class="button button-highlighted" type="submit">Sign in to Openstead</button>
                </form>
                <form data-openstead-managed-create class="mt-4 space-y-4" hidden>
                    <div data-openstead-configuration class="space-y-4">
                        @if (in_array($kind, ['web', 'static', 'private', 'worker', 'cron'], true))
                            <fieldset class="space-y-2">
                                <legend class="mb-2 font-semibold">Deployment source</legend>
                                <label class="block">
                                    Source type
                                    <select class="input w-full" name="sourceType">
                                        <option value="github">Import from GitHub</option>
                                        <option value="repository">Public Git URL</option>
                                        @if ($kind !== 'static')
                                            <option value="image">Container image</option>
                                        @endif
                                    </select>
                                </label>
                                <div data-github-picker class="space-y-2">
                                    <p data-github-status role="status" class="text-sm text-neutral-500 dark:text-fg-dim"></p>
                                    <button type="button" class="button" data-github-connect hidden>Connect GitHub</button>
                                    <div data-github-repositories class="space-y-2" hidden>
                                        <label class="block">GitHub account<select class="input w-full" data-github-account></select></label>
                                        <label class="block">Repository<select class="input w-full" data-github-repository></select></label>
                                        <div class="flex items-center gap-2" data-github-pagination hidden>
                                            <button type="button" class="button" data-github-previous>Previous repositories</button>
                                            <button type="button" class="button" data-github-next>More repositories</button>
                                        </div>
                                        <label class="block">GitHub branch<select class="input w-full" data-github-branch></select></label>
                                        <button type="button" class="button" data-github-more-branches hidden>More branches</button>
                                    </div>
                                </div>
                                <label class="block" data-repository hidden>Repository URL<input class="input w-full" name="repository" type="url"></label>
                                <label class="block" data-repository hidden>Branch<input class="input w-full" name="branch" value="main"></label>
                                @if ($kind === 'cron')
                                    <label class="block" data-git-setting>Start command<input class="input w-full" name="startCommand" placeholder="npm run scheduled-task"></label>
                                @endif
                                <label class="block" data-image hidden>Container image<input class="input w-full" name="image" placeholder="nginx:alpine"></label>
                            </fieldset>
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
                        @if (in_array($kind, ['web', 'private', 'static', 'worker', 'cron'], true))
                            <details>
                                <summary class="cursor-pointer font-semibold">Build and runtime settings</summary>
                                <label class="mt-2 block" data-git-setting>Root directory<input class="input w-full" name="rootDirectory" placeholder="Repository root"></label>
                                <label class="mt-2 block" data-git-setting>Build command<input class="input w-full" name="buildCommand" placeholder="Use the detected build command"></label>
                                @if (in_array($kind, ['web', 'private', 'worker'], true))
                                    <label class="mt-2 block" data-git-setting>Start command<input class="input w-full" name="startCommand" placeholder="Use the detected start command"></label>
                                @endif
                                @if ($kind === 'static')
                                    <label class="mt-2 block">Publish directory<input class="input w-full" name="publishDirectory" placeholder="dist"></label>
                                @elseif (in_array($kind, ['web', 'private'], true))
                                    <label class="mt-2 block">Application port<input class="input w-full" name="port" type="number" min="1" max="65535" placeholder="8000"></label>
                                @endif
                            </details>
                        @endif
                        <fieldset class="space-y-3 border-t border-neutral-200 pt-3 dark:border-white/[0.08]">
                            <legend class="mb-2 font-semibold">Project settings</legend>
                            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label class="block">Workspace<select class="input w-full" name="workspace" required></select></label>
                                <label class="block">Project<select class="input w-full" name="project" required></select></label>
                                <label class="block" data-new-project hidden>
                                    New project name
                                    <input class="input w-full" name="projectName" maxlength="80"
                                        placeholder="Defaults to the service name">
                                </label>
                                <label class="block" data-environment>Environment<select class="input w-full" name="environment"></select></label>
                            </div>
                        </fieldset>
                        <button class="button button-highlighted" type="button" data-openstead-review-next>Review deployment</button>
                    </div>

                    <section data-openstead-review aria-labelledby="openstead-review-heading" class="space-y-4" hidden>
                        <h2 id="openstead-review-heading" tabindex="-1" class="text-base font-semibold">Review deployment</h2>
                        <dl class="grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 p-3 sm:grid-cols-2 dark:border-white/[0.08]">
                            <div><dt class="text-sm text-neutral-500">Service</dt><dd data-review-service></dd></div>
                            <div><dt class="text-sm text-neutral-500">Destination</dt><dd>Openstead Managed</dd></div>
                            <div data-review-source-row hidden><dt class="text-sm text-neutral-500">Source</dt><dd class="break-all" data-review-source></dd></div>
                            <div><dt class="text-sm text-neutral-500">Project</dt><dd data-review-project></dd></div>
                            <div class="sm:col-span-2"><dt class="text-sm text-neutral-500">Pricing</dt><dd data-review-price role="status"></dd></div>
                        </dl>
                        <label class="block">Region<select class="input w-full" name="region" required></select></label>
                        @if ($kind === 'web')
                            <label class="block" data-openstead-capacity hidden>Runtime size<select class="input w-full" name="plan" disabled></select></label>
                        @endif
                        @can('createAnyResource')
                            <details>
                                <summary class="cursor-pointer text-sm font-semibold">Deploy to a server you own</summary>
                                <p class="mt-2 text-sm text-neutral-500 dark:text-fg-dim">Choose a project and environment to open resource setup and select a connected server.</p>
                                @php($serverProjects = App\Models\Project::ownedByCurrentTeam()->with('environments')->get())
                                <div class="mt-2 flex flex-wrap gap-2">
                                    @foreach ($serverProjects as $project)
                                        @foreach ($project->environments as $environment)
                                            @can('createAnyResource', [$environment])
                                            <a class="button" href="{{ route('project.resource.create', ['project_uuid' => $project->uuid, 'environment_uuid' => $environment->uuid]) }}">
                                                {{ $project->name }} / {{ $environment->name }}
                                            </a>
                                            @endcan
                                        @endforeach
                                    @endforeach
                                    @can('create', App\Models\Server::class)
                                        <a class="button" href="{{ route('server.create') }}">Connect a server</a>
                                    @endcan
                                    @if ($serverProjects->isEmpty())
                                        <a class="button" href="{{ route('project.index') }}">Go to projects</a>
                                    @endif
                                </div>
                            </details>
                        @endcan
                        <div class="flex flex-wrap gap-2">
                            <button class="button" type="button" data-openstead-review-back>Edit settings</button>
                            <button class="button" type="submit" name="intent" value="save">Save draft</button>
                            <button class="button button-highlighted" type="submit" name="intent" value="deploy" hidden>Deploy</button>
                        </div>
                    </section>
                </form>
                <p data-openstead-managed-error role="alert" tabindex="-1" class="mt-3 text-sm text-error" hidden></p>
                <button data-openstead-deploy-draft class="button button-highlighted mt-3" type="button" hidden>Deploy draft</button>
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
                <a data-openstead-managed-finished class="button mt-3" href="{{ $deployments }}" hidden>Create another resource</a>
            </div>
        </section>
    @endif
</div>
