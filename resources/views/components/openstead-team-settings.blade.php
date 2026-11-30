<form data-team-general class="application-settings-form" hidden>
    <x-application.settings-section title="General">
        <div class="grid gap-4 lg:grid-cols-2">
            <div class="lg:col-span-2">
                <div class="mb-1.5 text-sm font-medium leading-4">Workspace ID</div>
                <div class="flex items-center gap-2">
                    <code class="break-all" data-team-id></code>
                    <x-copy-button resolve="$el.previousElementSibling.textContent" label="Copy workspace ID" />
                </div>
            </div>
            <x-forms.input name="name" label="Name" aria-label="Name" maxlength="80" required />
            <x-forms.input name="description" label="Description" aria-label="Description" />
            <x-forms.input name="notificationEmail" label="Email" aria-label="Email" type="email"
                helper="Receive workspace updates at a verified email address belonging to a member." />
            <x-forms.input name="timezone" label="Time zone" aria-label="Time zone" required />
            <label class="block text-sm font-medium">
                Default region
                <select name="defaultRegion" class="input mt-1.5 w-full" required></select>
            </label>
            <div class="lg:col-span-2">
                <div class="mb-1.5 text-sm font-medium leading-4">Avatar</div>
                <div class="flex items-center gap-4">
                    <span data-team-avatar aria-hidden="true"
                        class="flex size-16 shrink-0 items-center justify-center rounded-xl font-semibold text-neutral-700 text-2xl"></span>
                    <label class="block text-sm font-medium">
                        Avatar color
                        <select name="avatarColor" class="input mt-1.5 w-full">
                            <option value="#e6daff">Lavender</option>
                            <option value="#d9f7e9">Mint</option>
                            <option value="#d5edff">Sky</option>
                            <option value="#ffe8cc">Peach</option>
                            <option value="#ffdfe6">Rose</option>
                            <option value="#e3e3e3">Gray</option>
                        </select>
                    </label>
                </div>
            </div>
        </div>
    </x-application.settings-section>
    <x-application.settings-section title="Deploy policy">
        <label class="block text-sm font-medium">
            Overlapping deployments
            <select name="overlappingDeploys" class="input mt-1.5 w-full">
                <option value="cancel">Cancel older deployment</option>
                <option value="queue">Queue deployments</option>
            </select>
        </label>
    </x-application.settings-section>
    <x-application.settings-section title="Security">
        <div class="grid gap-4 lg:grid-cols-2">
            <x-forms.input name="securityContact" label="Security contact" aria-label="Security contact" type="email" />
            <label class="block text-sm font-medium">
                Two-factor authentication
                <select name="requireMfa" class="input mt-1.5 w-full" aria-describedby="workspace-mfa-hint">
                    <option value="false">Optional for members</option>
                    <option value="true">Required for all members</option>
                </select>
            </label>
        </div>
        <p id="workspace-mfa-hint" data-team-mfa-hint class="text-sm text-neutral-500 dark:text-fg-dim">
            Set up two-factor authentication in Account Security before requiring it for your workspace.
        </p>
        <a data-team-account-security class="button">Account Security</a>
    </x-application.settings-section>
    <x-forms.button type="submit" isHighlighted data-team-save>Save</x-forms.button>
</form>

<div data-team-documents hidden>
    <x-application.settings-section title="Documents">
        <p class="text-sm text-neutral-500 dark:text-fg-dim">
            Download a JSON inventory of this workspace’s projects, services, and shared variable groups.
        </p>
        <x-forms.button type="button" data-team-export>Export configuration</x-forms.button>
    </x-application.settings-section>
</div>
