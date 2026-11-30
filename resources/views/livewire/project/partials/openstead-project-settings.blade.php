<div x-cloak x-show="ready && editing" class="w-full max-w-none">
    <header class="mb-5">
        <h1 class="truncate text-[24px]! leading-7! font-semibold! tracking-tight!"
            x-text="{{ $scope === 'environment' ? 'environment?.name' : 'project?.name' }}"></h1>
        <p class="mt-1 text-[13px] text-neutral-500 dark:text-fg-dim">{{ ucfirst($scope) }} settings</p>
    </header>
    <div class="flex flex-col gap-6">
        <form x-on:submit.prevent="saveSettings($el)">
            <x-application.settings-section :title="ucfirst($scope).' details'">
                <div class="grid gap-4 sm:grid-cols-2">
                    <x-forms.input name="name" label="Name" aria-label="Name" maxlength="80" required
                        x-bind:value="{{ $scope === 'environment' ? 'environment?.name' : 'project?.name' }}" x-bind:disabled="!canEdit" />
                    @if ($scope === 'project')
                        <x-forms.input name="description" label="Description" aria-label="Description" maxlength="500"
                            x-bind:value="project?.description" x-bind:disabled="!canEdit" />
                    @endif
                </div>
                <x-slot:actions>
                    <x-forms.button type="submit" isHighlighted x-bind:disabled="loading || !canEdit">Save</x-forms.button>
                </x-slot:actions>
            </x-application.settings-section>
        </form>
        <div x-show="canDelete">
            <x-danger-zone :title="'Delete '.$scope">
                <p>Remove all resources before permanently deleting this {{ $scope }}.</p>
                <x-slot:action>
                    <x-modal-input :title="'Delete '.$scope" :button-title="'Delete '.$scope" :close-event="null" isErrorButton>
                        <form class="space-y-4" x-on:submit.prevent="deleteRecord($el)">
                            <p>Type the {{ $scope }} name to confirm.</p>
                            <x-forms.input name="confirm" :label="ucfirst($scope).' name'" :aria-label="ucfirst($scope).' name'" required />
                            <p data-confirm-error role="alert" class="text-sm text-error" hidden></p>
                            <x-forms.button type="submit" x-bind:disabled="loading" isError>Confirm</x-forms.button>
                        </form>
                    </x-modal-input>
                </x-slot:action>
            </x-danger-zone>
        </div>
    </div>
</div>
