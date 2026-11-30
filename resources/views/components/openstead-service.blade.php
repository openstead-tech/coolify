@assets
    <script type="module" src="{{ asset('js/openstead-service.js') }}"></script>
@endassets
<section data-openstead-service wire:ignore class="application-settings-form w-full space-y-4" aria-labelledby="managed-resource-name">
    <nav class="flex items-center gap-2" aria-label="Project navigation">
        <a data-resource-project class="button" href="{{ route('project.index') }}">Projects</a>
    </nav>
    <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
            <h1 id="managed-resource-name" data-resource-name>Resource</h1>
            <p data-resource-context class="mt-1 text-sm text-neutral-500 dark:text-fg-dim">Openstead Managed</p>
        </div>
        <div class="flex flex-wrap gap-2">
            <a data-resource-url class="button" target="_blank" rel="noopener noreferrer" hidden>Open app</a>
            <button data-resource-deploy type="button" class="button button-highlighted" hidden>Deploy</button>
        </div>
    </header>
    <p data-resource-status role="status" class="text-sm"></p>
    <p data-resource-error role="alert" class="text-sm text-error" hidden></p>
    <form data-resource-login class="max-w-sm space-y-3" hidden>
        <label class="block">Openstead email<input name="email" class="input w-full" type="email" autocomplete="username" required></label>
        <label class="block">Password<input name="password" class="input w-full" type="password" autocomplete="current-password" required></label>
        <button type="submit" class="button button-highlighted">Sign in to Openstead</button>
    </form>
    <div data-resource-layout class="grid min-w-0 gap-4 md:grid-cols-[13rem_minmax(0,1fr)]" hidden>
        <nav data-resource-nav aria-label="Resource pages" class="flex flex-wrap gap-1 self-start rounded-lg border border-neutral-200 p-2 md:flex-col md:items-stretch dark:border-white/10"></nav>
        <section class="application-settings-section min-w-0" aria-labelledby="managed-resource-panel">
            <div class="application-settings-section-header">
                <h2 id="managed-resource-panel" data-resource-panel-title class="font-semibold"></h2>
            </div>
            <div class="application-settings-section-body min-w-0 space-y-4" data-resource-panel></div>
        </section>
    </div>
</section>
