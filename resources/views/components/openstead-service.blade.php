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
                <a data-resource-links data-resource-url class="button" target="_blank" rel="noopener noreferrer" hidden>
                    <x-reicon name="link" class="size-3.5" />
                    Open app
                </a>
                <div data-resource-deploy-actions class="split-action relative" hidden>
                    <button data-resource-deploy type="button" class="split-action-main">
                        <x-reicon name="play-circle" class="size-3.5" />
                        <span data-resource-deploy-label>Deploy</span>
                    </button>
                    <details data-resource-menu class="relative" hidden x-data
                        @click.outside="$el.open = false"
                        @focusout="if ($event.relatedTarget && !$el.contains($event.relatedTarget)) $el.open = false"
                        @keydown.escape="if ($el.open) { $event.stopPropagation(); $el.open = false; $refs.trigger.focus() }">
                        <summary class="split-action-caret cursor-pointer list-none" aria-label="Service actions" x-ref="trigger">
                            <x-reicon name="chevron-down" class="size-3.5" />
                        </summary>
                        <div data-resource-lifecycle class="listbox-panel right-0! left-auto! z-50! [&_button]:min-h-10"></div>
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
    <template data-resource-domain-badge>
        <x-status-badge dynamic>
            <span class="size-1.5 shrink-0 rounded-full" aria-hidden="true"></span>
            <span></span>
        </x-status-badge>
    </template>
    <dialog data-resource-domain-dialog aria-labelledby="managed-domain-title"
        class="m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100%_-_2rem))] overflow-y-auto rounded-xl border border-neutral-200 bg-white p-5 text-black shadow-xl backdrop:bg-black/40 dark:border-white/10 dark:bg-panel dark:text-fg">
        <header class="mb-4 flex items-start justify-between gap-3">
            <h2 id="managed-domain-title" data-resource-domain-title class="min-w-0 wrap-anywhere text-lg font-semibold" tabindex="-1"></h2>
            <form method="dialog"><button type="submit" class="button">Close</button></form>
        </header>
        <div data-resource-domain-content class="space-y-4"></div>
    </dialog>

    <div data-resource-summary class="openstead-flow-surface" hidden>
        <div class="openstead-flow-header">
            <div class="min-w-0">
                <a data-resource-summary-project class="openstead-flow-back"><span aria-hidden="true">←</span> <span data-resource-summary-project-name></span></a>
                <h2 data-resource-summary-name class="break-words"></h2>
                <p data-resource-summary-release class="openstead-flow-meta"></p>
            </div>
            <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <span data-resource-summary-state class="openstead-flow-status"></span>
                <a data-resource-summary-app class="openstead-flow-link min-w-0 truncate" target="_blank" rel="noopener noreferrer" hidden></a>
            </div>
        </div>
        <nav data-resource-summary-tabs class="openstead-flow-tabs" aria-label="Service overview"></nav>
    </div>

    <div data-resource-layout class="application-settings-workspace mt-4 w-full min-w-0 max-w-none lg:mt-0" hidden>
        <section class="application-settings-section min-w-0" data-resource-panel-shell aria-labelledby="managed-resource-panel">
            <div class="application-settings-section-header">
                <h2 id="managed-resource-panel" data-resource-panel-title class="font-semibold"></h2>
            </div>
            <div class="application-settings-section-body min-w-0 space-y-4" data-resource-panel></div>
        </section>
    </div>
</section>
