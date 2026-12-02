@php
    registerMainNavContext(0, 'Dashboard', 'Back to the main menu', 'Resource');
    $settingsIcons = [
        'general' => 'settings', 'domains' => 'globe', 'environment' => 'variables',
        'connections' => 'link', 'logs' => 'unordered-list', 'deployments' => 'time-back',
        'build-logs' => 'file-content', 'usage' => 'graph', 'analytics' => 'analytics',
        'runs' => 'play-circle', 'backups' => 'database', 'secret-files' => 'keys',
        'events' => 'time-back', 'jobs' => 'play-circle', 'disks' => 'storages',
        'previews' => 'eye', 'security' => 'shield-alert', 'advanced' => 'sliders',
        'terminal' => 'browser-terminal', 'danger' => 'danger',
    ];
@endphp
@assets
    <script type="module" src="{{ asset('js/openstead-service.js').'?v='.substr(sha1_file(public_path('js/openstead-service.js')), 0, 12) }}"></script>
    @if (request()->query('tab') === 'terminal')
        @vite('resources/js/openstead-terminal.js')
    @endif
@endassets

<section data-openstead-service wire:ignore class="application-settings-form w-full space-y-4" aria-labelledby="managed-resource-name">
    <div data-resource-header class="mb-3 flex w-full min-w-0 flex-wrap items-start justify-between gap-3 xl:mb-0">
        <div class="min-w-0">
            <h1 id="managed-resource-name" data-resource-name class="truncate text-[24px]! leading-7! font-semibold! tracking-tight! xl:sr-only">Resource</h1>
            <div data-resource-breadcrumb class="mt-2 flex min-w-0 items-center gap-1 text-[13px] xl:mt-0" hidden>
                <span class="hidden text-neutral-400 xl:inline" aria-hidden="true">/</span>
                <a data-resource-project class="min-w-0 truncate rounded-md px-2 py-1.5 font-semibold hover:bg-neutral-100 dark:hover:bg-white/5" href="{{ route('project.index') }}">Projects</a>
                <span class="text-neutral-400" aria-hidden="true">/</span>
                <a data-resource-environment class="min-w-0 truncate px-1 text-neutral-500 hover:underline dark:text-fg-dim"></a>
                <span class="hidden text-neutral-400 xl:inline" aria-hidden="true">/</span>
                <span data-resource-crumb-name class="hidden min-w-0 truncate px-1 font-semibold xl:inline"></span>
                <span data-resource-badge class="ml-1 inline-flex shrink-0 items-center gap-1.5 text-xs">
                    <span data-resource-dot class="size-1.5 rounded-full"></span>
                    <span data-resource-context></span>
                </span>
            </div>
        </div>
        <div data-resource-action-anchor class="shrink-0">
            <div data-resource-actions class="resource-heading-navbar application-heading-actions flex items-center gap-1">
                <details data-resource-links class="relative" hidden>
                    <summary class="button cursor-pointer list-none">
                        <x-reicon name="link" class="size-3.5" />
                        Links
                        <x-reicon name="chevron-down" class="size-3" />
                    </summary>
                    <div class="listbox-panel absolute right-0 z-50 min-w-44">
                        <a data-resource-url class="listbox-option" target="_blank" rel="noopener noreferrer">Open app</a>
                    </div>
                </details>
                <div data-resource-deploy-actions class="split-action relative" hidden>
                    <button data-resource-deploy type="button" class="split-action-main">
                        <x-reicon name="play-circle" class="size-3.5" />
                        <span data-resource-deploy-label>Deploy</span>
                    </button>
                    <details data-resource-menu class="relative" hidden>
                        <summary class="split-action-caret cursor-pointer list-none" aria-label="Deployment actions">
                            <x-reicon name="chevron-down" class="size-3.5" />
                        </summary>
                        <div data-resource-lifecycle class="listbox-panel absolute right-0 z-50 min-w-46"></div>
                    </details>
                </div>
            </div>
        </div>
    </div>
    <p data-resource-status role="status" class="text-sm"></p>
    <div data-resource-loading class="openstead-loading space-y-4" role="status">
        <span class="sr-only">Loading service</span>
        <div aria-hidden="true" class="space-y-4 rounded-xl border border-neutral-200 bg-white p-4 dark:border-white/10 dark:bg-panel">
            <x-skeleton class="h-4 w-32" />
            <div class="grid gap-3 md:grid-cols-2">
                <x-skeleton class="h-9 w-full" />
                <x-skeleton class="h-9 w-full" />
            </div>
        </div>
    </div>
    <p data-resource-error role="alert" class="text-sm text-error" hidden></p>
    <form data-resource-login class="max-w-sm space-y-3" hidden>
        <label class="block">Openstead email<input name="email" class="input w-full" type="email" autocomplete="username" required></label>
        <label class="block">Password<input name="password" class="input w-full" type="password" autocomplete="current-password" required></label>
        <button type="submit" class="button button-highlighted">Sign in to Openstead</button>
    </form>

    <div data-resource-nav-anchor>
        <div data-resource-nav-wrap class="nav-context-menu" hidden>
            <nav data-resource-nav class="grid grid-cols-1 gap-0.5" aria-label="Configuration sections"></nav>
        </div>
    </div>
    @foreach ($settingsIcons as $key => $icon)
        <template data-resource-icon="{{ $key }}"><x-reicon :name="$icon" class="menu-item-icon" /></template>
    @endforeach
    <template data-resource-settings-card>
        <section class="application-settings-section min-w-0">
            <header class="application-settings-section-header"><h3></h3></header>
            <div class="application-settings-section-body space-y-3"></div>
        </section>
    </template>

    <div data-resource-layout class="application-settings-workspace mt-4 w-full min-w-0 max-w-none lg:mt-0" hidden>
        <section class="application-settings-section min-w-0" data-resource-panel-shell aria-labelledby="managed-resource-panel">
            <div class="application-settings-section-header">
                <h2 id="managed-resource-panel" data-resource-panel-title class="font-semibold"></h2>
            </div>
            <div class="application-settings-section-body min-w-0 space-y-4" data-resource-panel></div>
        </section>
    </div>
</section>
