@assets
    <script type="module" src="{{ asset('js/openstead-agent.js').'?v='.substr(sha1_file(public_path('js/openstead-agent.js')), 0, 12) }}"></script>
@endassets

<section data-openstead-agent wire:ignore class="mx-auto w-full max-w-4xl min-w-0 space-y-5" aria-labelledby="openstead-agent-title">
    <header class="space-y-2">
        <h1 id="openstead-agent-title">Agent</h1>
        <p class="text-sm text-neutral-500 dark:text-fg-dim">Investigate failed deployments and verify a repair in a private preview.</p>
    </header>
    <x-application.settings-section title="Deployment context">
        <form data-agent-picker class="grid gap-3 md:grid-cols-3" hidden>
            <label class="space-y-1 text-sm">Workspace<select class="input w-full" name="workspace"></select></label>
            <label class="space-y-1 text-sm">Service<select class="input w-full" name="service"></select></label>
            <label class="space-y-1 text-sm">Failed deployment<select class="input w-full" name="deployment"></select></label>
        </form>
        <p data-agent-status class="text-sm text-neutral-500 dark:text-fg-dim" role="status">Loading workspace…</p>
    </x-application.settings-section>
    <div data-agent-result class="space-y-4" aria-label="Agent activity"></div>
</section>
