@props(['dashboard' => false])
@assets
    <script type="module" src="{{ asset('js/openstead-projects.js').'?v='.substr(sha1_file(public_path('js/openstead-projects.js')), 0, 12) }}"></script>
@endassets

<section data-openstead-projects wire:ignore class="min-w-0 space-y-5" aria-labelledby="openstead-projects-title">
    <header class="flex flex-wrap items-center justify-between gap-3">
        @if ($dashboard)
            <h2 id="openstead-projects-title" class="text-lg font-semibold"><a href="{{ route('project.index') }}">Projects</a></h2>
        @else
            <h1 id="openstead-projects-title">Projects</h1>
        @endif
        <div class="flex flex-wrap items-center gap-2">
            <div data-project-canvas data-from="{{ $dashboard ? 'dashboard' : 'projects' }}" hidden>
                <x-canvas-view-toggle :views="['list' => ['List view', 'unordered-list']]"
                    :canvas-url="route('dashboard.canvas')" />
            </div>
            <div data-project-actions class="flex flex-wrap gap-2" hidden>
                <a data-project-import class="button button-highlighted" hidden>Import repository</a>
                <button data-project-new type="button" aria-haspopup="dialog" class="button button-highlighted">New project</button>
            </div>
        </div>
    </header>

    <div data-project-trial class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 p-3 text-sm dark:border-white/10" hidden>
        <p data-project-trial-status></p>
        <a data-project-trial-billing class="button" hidden>View trial</a>
    </div>

    <p data-project-status role="status" class="text-sm"></p>
    <p data-project-error role="alert" class="text-sm text-error" hidden></p>
    <button data-project-retry type="button" class="button" hidden>Retry</button>

    <form data-project-login class="max-w-sm space-y-3" hidden>
        <label class="block">Openstead email<input class="input w-full" name="email" type="email" autocomplete="username" required></label>
        <label class="block">Password<input class="input w-full" name="password" type="password" autocomplete="current-password" required></label>
        <button class="button button-highlighted" type="submit">Sign in to Openstead</button>
    </form>

    <div data-project-toolbar class="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center" hidden>
        <x-openstead-project-search label="Search projects and services" />
        <label data-project-workspace-field class="openstead-project-select">
            <span class="sr-only">Workspace</span>
            <select data-project-workspace class="openstead-project-field"></select>
            <x-reicon name="chevron-down" class="openstead-project-field-icon" />
        </label>
    </div>

    <dialog data-project-dialog aria-labelledby="new-project-title" class="m-auto w-[min(36rem,calc(100%_-_2rem))] rounded-xl border border-neutral-200 bg-white p-5 text-black shadow-xl backdrop:bg-black/40 dark:border-white/10 dark:bg-panel dark:text-fg">
        <header class="mb-4 flex items-center justify-between gap-3">
            <h2 id="new-project-title" class="text-lg font-semibold">New Project</h2>
            <button data-project-cancel class="button" type="button">Cancel</button>
        </header>
        <form data-project-create class="space-y-4">
            <div class="grid gap-4 sm:grid-cols-2">
                <label class="block">Name<input class="input w-full" name="name" maxlength="80" placeholder="Your project name" required autofocus></label>
                <label class="block">Description<input class="input w-full" name="description" maxlength="500" placeholder="A short project description"></label>
            </div>
            <p class="rounded-lg border border-neutral-200 px-3 py-2 text-sm text-neutral-500 dark:border-white/10 dark:text-fg-dim">A Production environment will be created automatically.</p>
            <p data-project-create-error role="alert" class="text-sm text-error" hidden></p>
            <footer class="flex justify-end border-t border-neutral-200 pt-4 dark:border-white/10">
                <button class="button button-highlighted" type="submit">Create project</button>
            </footer>
        </form>
    </dialog>

    <template data-project-card-icon>
        <span class="grid size-8 shrink-0 place-items-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-white/10 dark:bg-white/5 dark:text-fg-dim">
            <x-reicon name="layers" class="size-4" />
        </span>
    </template>
    <div data-project-loading class="openstead-loading grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" role="status">
        <span class="sr-only">Loading projects</span>
        @for ($index = 0; $index < 3; $index++)
            <div aria-hidden="true" class="flex min-h-24 flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-panel">
                <div class="flex items-center gap-3">
                    <x-skeleton class="size-8 shrink-0 rounded-lg" />
                    <x-skeleton class="h-3.5 w-2/5" />
                </div>
                <x-skeleton class="h-2.5 w-1/4" />
            </div>
        @endfor
    </div>
    <div data-project-list class="space-y-6"></div>
</section>
