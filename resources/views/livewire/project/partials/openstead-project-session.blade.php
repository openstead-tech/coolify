<p x-cloak x-show="loading && !ready" role="status">Loading…</p>
<p x-cloak x-show="notice" x-text="notice" role="status"></p>
<p x-cloak x-show="error" x-text="error" role="alert" class="text-sm text-error"></p>
<form x-cloak x-show="needsLogin" x-on:submit.prevent="signIn($el)" class="max-w-sm space-y-3">
    <x-forms.input name="email" type="email" label="Openstead email" aria-label="Openstead email" autocomplete="username" required />
    <x-forms.input name="password" type="password" label="Password" aria-label="Password" autocomplete="current-password" required />
    <p data-confirm-error role="alert" class="text-sm text-error" hidden></p>
    <x-forms.button type="submit" isHighlighted x-bind:disabled="loading">Sign in to Openstead</x-forms.button>
</form>

<script>
    function opensteadProjectPage(moduleUrl, scope) {
        return {
            init() {
                import(moduleUrl).then(({ initializeProjectPage }) => initializeProjectPage(this, scope))
                    .catch(() => { this.error = 'The project page could not load. Refresh to try again.'; this.loading = false; });
            },
            loading: true,
            ready: false,
            needsLogin: false,
            error: '',
            notice: '',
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
