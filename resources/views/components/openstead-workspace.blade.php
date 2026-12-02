@assets
    <script type="module" src="{{ asset('js/openstead-workspace.js').'?v='.substr(sha1_file(public_path('js/openstead-workspace.js')).sha1_file(public_path('js/openstead-account-settings.js')).sha1_file(public_path('js/openstead-notification-settings.js')), 0, 12) }}"></script>
@endassets
<section data-openstead-workspace-console wire:ignore class="application-settings-workspace w-full space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
            <h1 data-workspace-heading class="truncate text-[24px]! leading-7! font-semibold! tracking-tight!">Workspace</h1>
            <p data-workspace-context class="text-sm text-neutral-500 dark:text-fg-dim"></p>
        </div>
        <label data-workspace-picker hidden>Workspace<select class="input" data-workspace-select></select></label>
    </header>
    <p data-workspace-status role="status" class="text-sm"></p>
    <p data-workspace-error role="alert" class="text-sm text-error" hidden></p>
    <form data-workspace-login class="max-w-sm space-y-3" hidden>
        <label class="block">Openstead email<input name="email" class="input w-full" type="email" autocomplete="username" required></label>
        <label class="block">Password<input name="password" class="input w-full" type="password" autocomplete="current-password" required></label>
        <button type="submit" class="button button-highlighted">Sign in to Openstead</button>
    </form>
    @if (request()->query('tab', 'settings') === 'settings')
        <div data-workspace-panel class="flex min-w-0 flex-col gap-6">
            <x-openstead-team-settings />
        </div>
    @elseif (request()->query('tab') === 'new-team')
        <div data-workspace-panel hidden>
            <form data-workspace-create-team>
                <x-application.settings-section title="Team details"
                    description="Your new workspace starts on Hobby with its own projects, usage, and seats.">
                    <x-forms.input name="name" label="Team name" aria-label="Team name" maxlength="80" required />
                    <x-slot:actions>
                        <x-forms.button type="submit" isHighlighted>Create team</x-forms.button>
                    </x-slot:actions>
                </x-application.settings-section>
            </form>
        </div>
    @elseif (request()->query('tab') === 'billing')
        <div data-workspace-panel class="min-w-0">
            <x-openstead-team-billing />
        </div>
    @elseif (request()->query('tab') === 'workspace-danger')
        <div data-workspace-panel class="min-w-0">
            <x-openstead-team-danger-zone />
        </div>
    @elseif (in_array(request()->query('tab'), ['profile', 'account-security', 'api-keys', 'notifications'], true))
        <x-skeleton.form data-workspace-loading class="openstead-loading rounded-xl border border-neutral-200 bg-white p-4 dark:border-white/10 dark:bg-panel"
            :fields="2" label="Loading workspace" />
        <div data-workspace-panel class="min-w-0 space-y-4"></div>
    @else
        <x-skeleton.form data-workspace-loading class="openstead-loading rounded-xl border border-neutral-200 bg-white p-4 dark:border-white/10 dark:bg-panel"
            :fields="2" label="Loading workspace" />
        <x-application.settings-section title="" class="min-w-0">
            <div data-workspace-panel class="min-w-0 space-y-4"></div>
        </x-application.settings-section>
    @endif
</section>
