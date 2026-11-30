<div data-team-danger class="flex flex-col gap-6" hidden>
    <x-application.settings-section title="Ownership" data-team-ownership hidden>
        <form data-team-transfer class="application-settings-form space-y-4">
            <p class="text-sm text-neutral-500 dark:text-fg-dim">
                Transfer ownership to an existing member. Your role will change to Admin.
            </p>
            <label class="block text-sm font-medium">
                New owner
                <select name="member" class="input mt-1.5 w-full" required></select>
            </label>
            <x-forms.input name="confirm" label="Confirm new owner’s email" aria-label="Confirm new owner’s email" type="email" required />
            <x-forms.button type="submit">Transfer ownership</x-forms.button>
        </form>
    </x-application.settings-section>
    <x-application.settings-section title="Danger zone" data-team-danger-zone>
        <x-danger-zone title="Workspace access">
            <p data-team-danger-description></p>
            <x-slot:action>
                <x-modal-input title="Confirm workspace action" buttonTitle="Continue" :close-event="null" isErrorButton>
                    <form class="space-y-4"
                        x-on:submit.prevent="$root.dispatchEvent(new CustomEvent('openstead-workspace-confirm', { detail: $el, bubbles: true }))">
                        <p>Type the workspace name to confirm.</p>
                        <x-forms.input name="confirm" label="Workspace name" aria-label="Workspace name" required />
                        <p data-team-danger-error role="alert" class="text-sm text-error" hidden></p>
                        <x-forms.button type="submit" isError>Confirm</x-forms.button>
                    </form>
                </x-modal-input>
            </x-slot:action>
        </x-danger-zone>
    </x-application.settings-section>
</div>
