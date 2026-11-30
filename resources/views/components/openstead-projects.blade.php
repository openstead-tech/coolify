@props(['dashboard' => false])
@assets
    <script type="module" src="{{ asset('js/openstead-projects.js') }}"></script>
@endassets

<section data-openstead-projects wire:ignore class="min-w-0 space-y-4" aria-labelledby="openstead-projects-title">
    <header class="flex flex-wrap items-center justify-between gap-3">
        @if ($dashboard)
            <h2 id="openstead-projects-title" class="text-lg font-semibold"><a href="{{ route('project.index') }}">Projects</a></h2>
        @else
            <h1 id="openstead-projects-title">Projects</h1>
        @endif
        <div data-project-actions class="flex flex-wrap gap-2" hidden>
            <a data-project-import class="button" href="{{ route('onboarding', ['step' => 'openstead-deploy', 'resource' => 'web']) }}">Import a repository</a>
            <button data-project-new type="button" class="button button-highlighted">New project</button>
        </div>
    </header>

    <p data-project-status role="status" class="text-sm"></p>
    <p data-project-error role="alert" class="text-sm text-error" hidden></p>
    <button data-project-retry type="button" class="button" hidden>Retry</button>

    <form data-project-login class="max-w-sm space-y-3" hidden>
        <label class="block">Openstead email<input class="input w-full" name="email" type="email" autocomplete="username" required></label>
        <label class="block">Password<input class="input w-full" name="password" type="password" autocomplete="current-password" required></label>
        <button class="button button-highlighted" type="submit">Sign in to Openstead</button>
    </form>

    <div data-project-toolbar class="flex flex-wrap items-end gap-3" hidden>
        <label class="block">Workspace<select data-project-workspace class="input"></select></label>
        <label class="block">Search projects and services<input data-project-search class="input" type="search"></label>
    </div>

    <form data-project-create class="max-w-lg space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-white/10" hidden>
        <label class="block">Project name<input class="input w-full" name="name" maxlength="80" required></label>
        <label class="block">Description <span class="text-neutral-500">(optional)</span><textarea class="input w-full" name="description" maxlength="500" rows="2"></textarea></label>
        <div class="flex gap-2">
            <button class="button button-highlighted" type="submit">Create project</button>
            <button data-project-cancel class="button" type="button">Cancel</button>
        </div>
    </form>

    <div data-project-list class="space-y-3"></div>
</section>
