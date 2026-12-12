<div x-data="opensteadProjectPage(@js(asset('js/openstead-project-detail.js').'?v='.substr(sha1_file(public_path('js/openstead-project-detail.js')), 0, 12)), @js($scope))" data-openstead-project-detail wire:ignore>
    @include('livewire.project.partials.openstead-project-session')
    @include('livewire.project.partials.openstead-project-settings', ['scope' => $scope])

    <div x-cloak x-show="ready && !editing" class="space-y-5">
        <header class="openstead-flow-surface openstead-flow-header">
            <div class="min-w-0">
                <a :href="projectsHref" class="openstead-flow-back">
                    <span aria-hidden="true">←</span> All projects
                </a>
                <div class="flex items-center gap-2">
                    <h1 class="min-w-0 truncate" x-text="project?.name"></h1>
                    <a x-show="projectSettingsHref" :href="projectSettingsHref" aria-label="Project settings"
                        class="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-fg-dim dark:hover:bg-white/5">
                        <x-reicon name="settings" class="size-4" />
                    </a>
                </div>
                <p x-show="project?.description" x-text="project?.description" class="mt-1 break-words text-sm text-neutral-500 dark:text-fg-dim"></p>
            </div>
            <a x-show="addResourceHref" :href="addResourceHref" class="button button-highlighted">
                <x-reicon name="plus" class="size-3.5" />
                New Resource
            </a>
        </header>

        <div class="openstead-flow-surface openstead-flow-header">
            <div class="flex flex-wrap items-center gap-2">
                <div x-show="environment" class="flex min-w-0 flex-wrap items-center gap-2">
                    <label x-show="environments.length > 1" class="openstead-project-select">
                        <span class="sr-only">Environment</span>
                        <select class="openstead-project-field" x-on:change="location.assign($event.target.value)">
                            <template x-for="item in environments" :key="item.id">
                                <option :value="item.href" :selected="item.id === environment?.id" x-text="item.name"></option>
                            </template>
                        </select>
                        <x-reicon name="chevron-down" class="openstead-project-field-icon" />
                    </label>
                    <span x-show="environments.length === 1" x-text="environment?.name" class="px-1 text-sm font-medium"></span>
                    <a x-show="environmentSettingsHref" :href="environmentSettingsHref" class="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-fg-dim dark:hover:bg-white/5" aria-label="Environment settings">
                        <x-reicon name="settings" class="size-4" />
                    </a>
                </div>
                <div x-show="canManageProject">
                    <x-modal-input title="New Environment" :close-event="null">
                        <x-slot:content>
                            <button type="button" class="button">New environment</button>
                        </x-slot:content>
                        @include('livewire.project.partials.new-environment-form', ['managed' => true])
                    </x-modal-input>
                </div>
                <a x-show="sharedVariablesHref" :href="sharedVariablesHref" class="button">Shared variables</a>
            </div>
            <x-openstead-project-views />
        </div>

        <x-openstead-project-search x-show="resources.length" label="Search services" model="search" />

        <div x-show="resources.length" class="openstead-flow-surface overflow-hidden">
            <table class="w-full table-fixed text-left text-sm">
                <caption class="sr-only">Services in the selected environment</caption>
                <thead class="border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-600 dark:border-white/10 dark:bg-white/5 dark:text-fg-dim">
                    <tr>
                        @foreach (['name' => 'Name', 'type' => 'Type', 'status' => 'Status'] as $column => $label)
                            <th scope="col" :aria-sort="ariaSort(@js($column))" @class(['p-0!', 'w-1/2' => $column === 'name', 'w-1/4' => $column !== 'name'])>
                                <button type="button" x-on:click="selectSort(@js($column))" class="flex w-full items-center gap-1 px-3 py-2.5 font-semibold hover:text-black focus-visible:outline-2 focus-visible:outline-accent dark:hover:text-fg sm:px-4">
                                    {{ $label }}
                                    <span aria-hidden="true" class="text-neutral-400" x-text="sortColumn === @js($column) ? (sortAscending ? '↑' : '↓') : '↕'"></span>
                                </button>
                            </th>
                        @endforeach
                    </tr>
                </thead>
                <tbody class="divide-y divide-neutral-200 dark:divide-white/10">
                    <template x-for="service in visibleResources" :key="service.id">
                        <tr class="hover:bg-neutral-50 dark:hover:bg-white/5">
                            <td class="px-3 py-3 sm:px-4">
                                <div class="flex min-w-0 items-center gap-2">
                                    <img x-show="service.logo" :src="service.logo || null" alt="" class="hidden size-4 shrink-0 sm:block">
                                    <div class="min-w-0">
                                        <a :href="service.href" x-text="service.name" class="block truncate font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-accent"></a>
                                        <a x-show="service.domain" :href="service.domain" x-text="service.domain ? new URL(service.domain).hostname : ''"
                                            target="_blank" rel="noopener noreferrer" class="block truncate text-xs text-neutral-500 hover:underline dark:text-fg-dim"></a>
                                        <a x-show="service.domainsHref" :href="service.domainsHref || null"
                                            :aria-label="'Domains for ' + service.name" class="inline-block text-xs text-neutral-600 underline underline-offset-2 dark:text-fg-dim">Domains</a>
                                    </div>
                                </div>
                            </td>
                            <td class="break-words whitespace-normal! px-2! py-3 text-xs text-neutral-600 dark:text-fg-dim sm:px-4!" x-text="service.type"></td>
                            <td class="px-3 py-3 sm:px-4">
                                <x-status-badge dynamic size="sm" class="whitespace-normal!">
                                    <span class="size-1.5 shrink-0 rounded-full" :class="service.tone" aria-hidden="true"></span>
                                    <span class="break-words capitalize" x-text="service.status"></span>
                                </x-status-badge>
                                <a x-show="service.releaseHref" :href="service.releaseHref || null"
                                    :aria-label="'Review latest release for ' + service.name"
                                    class="mt-1 block text-xs underline underline-offset-2">Review release</a>
                            </td>
                        </tr>
                    </template>
                    <tr x-show="!visibleResources.length">
                        <td colspan="3" class="px-4 py-6 text-center text-neutral-500 dark:text-fg-dim">No matching services.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div x-show="!resources.length">
            <x-empty title="No services yet" icon-name="layers" />
        </div>
    </div>
</div>
