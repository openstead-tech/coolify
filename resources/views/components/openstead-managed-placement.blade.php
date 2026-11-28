<div data-openstead-managed wire:ignore>
    <button type="button" data-openstead-managed-open
        class="group relative min-h-36 w-full cursor-pointer rounded-[10px] border border-neutral-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-px hover:border-neutral-300 hover:shadow-md dark:border-white/[0.08] dark:bg-white/[0.05] dark:hover:border-white/[0.14]">
        <span class="flex flex-col gap-4">
            <x-reicon name="cloud" class="size-10" />
            <span>
                <span class="mb-1 block text-[14px] font-semibold">Openstead Managed</span>
                <span class="block text-sm dark:text-neutral-400">Deploy apps and databases on Openstead’s infrastructure. No server setup required.</span>
            </span>
        </span>
    </button>

    <dialog data-openstead-managed-dialog aria-label="Openstead Managed"
        class="application-settings-form fixed inset-0 m-auto max-h-[90vh] w-[min(32rem,calc(100%-2rem))] overflow-auto rounded-xl border border-neutral-200 bg-white shadow-lg backdrop:bg-black/40 dark:border-white/[0.08] dark:bg-panel">
        <section class="application-settings-section">
            <div class="application-settings-section-header">
                <div><h2>Openstead Managed</h2></div>
                <button class="button" data-openstead-managed-close type="button">Close</button>
            </div>
            <div class="application-settings-section-body space-y-3">
                <p data-openstead-managed-status role="status" class="text-sm"></p>
                <form data-openstead-managed-login class="space-y-3" hidden>
                    <label class="block">Openstead email<input class="input w-full" name="email" type="email" autocomplete="username" required></label>
                    <label class="block">Password<input class="input w-full" name="password" type="password" autocomplete="current-password" required></label>
                    <button class="button button-highlighted" type="submit">Sign in to Openstead</button>
                </form>
                <form data-openstead-managed-create class="space-y-3" hidden>
                    <label class="block">Workspace<select class="input w-full" name="workspace" required></select></label>
                    <label class="block">Project<select class="input w-full" name="project" required></select></label>
                    <label class="block" data-new-project hidden>New project name<input class="input w-full" name="projectName" maxlength="80"></label>
                    <label class="block" data-environment>Environment<select class="input w-full" name="environment"></select></label>
                    <label class="block">Location<select class="input w-full" name="region" required></select></label>
                    <label class="block">Resource type<select class="input w-full" name="kind" required></select></label>
                    <label class="block">Service name<input class="input w-full" name="name" pattern="[a-z0-9][a-z0-9-]*" maxlength="63" required></label>
                    <fieldset data-source-fields class="space-y-2">
                        <legend>Source</legend>
                        <label class="block"><select class="input w-full" name="sourceType" aria-label="Source type">
                            <option value="repository">Public Git repository</option>
                            <option value="image">Container image</option>
                        </select></label>
                        <label class="block" data-repository>Repository URL<input class="input w-full" name="repository" type="url"></label>
                        <label class="block" data-repository>Branch<input class="input w-full" name="branch" value="main"></label>
                        <label class="block" data-image hidden>Container image<input class="input w-full" name="image" placeholder="nginx:alpine"></label>
                    </fieldset>
                    <div class="flex flex-wrap gap-2">
                        <button class="button" type="submit" name="intent" value="save">Save draft</button>
                        <button class="button button-highlighted" type="submit" name="intent" value="deploy" hidden>Deploy</button>
                    </div>
                </form>
                <p data-openstead-managed-error role="alert" class="text-sm text-error" hidden></p>
            </div>
        </section>
    </dialog>
</div>
