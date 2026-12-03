<div x-cloak x-show="loading && !ready && !needsLogin" class="openstead-loading space-y-5" role="status">
    <span class="sr-only">Loading project</span>
    <x-skeleton class="h-7 w-36 max-w-full" />
    <div aria-hidden="true" class="flex flex-wrap items-center gap-2">
        <x-skeleton class="h-9 w-28" />
        <x-skeleton class="h-9 w-24" />
    </div>
    <div aria-hidden="true" class="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-white/10 dark:bg-panel">
        <x-skeleton.table :rows="3" flush />
    </div>
</div>
<button x-cloak x-show="!loading && !ready && !needsLogin" type="button" x-on:click="init()" class="button">Retry loading project</button>
<form x-cloak x-show="needsLogin" x-on:submit.prevent="signIn($el)" class="max-w-sm space-y-3">
    <x-forms.input name="email" type="email" label="Openstead email" aria-label="Openstead email" autocomplete="username" required />
    <x-forms.input name="password" type="password" label="Password" aria-label="Password" autocomplete="current-password" required />
    <x-forms.button type="submit" isHighlighted x-bind:disabled="loading">Sign in to Openstead</x-forms.button>
</form>

<script>
    function opensteadProjectPage(moduleUrl, scope) {
        return {
            init() {
                this.loading = true;
                import(moduleUrl).then(({ initializeProjectPage }) => initializeProjectPage(this, scope))
                    .catch(() => {
                        this.loading = false;
                        window.toast?.('The project page could not load. Try again.', { type: 'danger' });
                    });
            },
            loading: true,
            ready: false,
            needsLogin: false,
            editing: false,
            canEdit: false,
            canDelete: false,
            project: null,
            environment: null,
            projectHref: '',
            environmentHref: '',
            canManageProject: false,
            projectSettingsHref: '',
            environmentSettingsHref: '',
            canvasHref: '',
            environments: [],
            resources: [],
            search: '',
            sortColumn: 'name',
            sortAscending: true,
            selectSort(column) {
                this.sortAscending = this.sortColumn !== column || !this.sortAscending;
                this.sortColumn = column;
            },
            ariaSort(column) {
                return this.sortColumn === column ? (this.sortAscending ? 'ascending' : 'descending') : 'none';
            },
            get visibleResources() {
                const query = this.search.trim().toLowerCase();
                const column = this.sortColumn;
                const direction = this.sortAscending ? 1 : -1;
                return this.resources.filter(item => [item.name, item.type, item.status].some(value => value.toLowerCase().includes(query)))
                    .sort((a, b) => direction * a[column].localeCompare(b[column]) || a.name.localeCompare(b.name));
            },
            addResourceHref: '',
            sharedVariablesHref: '',
        };
    }
</script>
