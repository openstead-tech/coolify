@php use App\Enums\ProxyTypes; @endphp
@assets
    <script type="module" src="{{ asset('js/openstead-managed-placement.js') }}"></script>
@endassets
<x-slot:title>
    {{ $currentState === 'openstead-deploy' ? 'Deployments | Openstead' : 'Onboarding | Openstead' }}
    </x-slot>
    <section class="application-settings-form w-full py-6">
        <div class="flex w-full flex-col items-center space-y-6">
            @if ($currentState === 'openstead-deploy')
                <x-openstead-deployments />
            @elseif (in_array($currentState, ['welcome', 'explanation', 'select-server-type'], true))
                <div class="w-full max-w-3xl">
                    <x-boarding-step title="Deploy your first project">
                        <x-slot:question>Import a repository and deploy it on Openstead Managed.</x-slot:question>
                        <x-slot:actions>
                            <div class="flex flex-wrap gap-2">
                                <a class="button button-highlighted"
                                    href="{{ route('onboarding', ['step' => 'openstead-deploy', 'resource' => 'web']) }}">
                                    <x-reicon name="sources" class="size-4" />
                                    Import from GitHub
                                </a>
                                <a class="button" href="{{ route('onboarding', ['step' => 'openstead-deploy']) }}">Other deployment types</a>
                            </div>
                            @can('create', App\Models\Server::class)
                                <a class="self-start text-sm text-neutral-600 underline underline-offset-4 dark:text-fg-dim"
                                    href="{{ route('server.create') }}">Connect your own server</a>
                            @endcan
                        </x-slot:actions>
                    </x-boarding-step>
                </div>
            @elseif ($currentState === 'private-key')
                <x-boarding-progress :currentStep="2" />
                <x-boarding-step title="SSH Authentication">
                    <x-slot:question>
                        Configure SSH key-based authentication for secure server access.
                    </x-slot:question>
                    <x-slot:actions>
                        @if ($privateKeys && $privateKeys->count() > 0)
                            @php
                                $privateKeyOptions = $privateKeys
                                    ->map(fn ($privateKey) => [
                                        'value' => $privateKey->id,
                                        'label' => $privateKey->name,
                                    ])
                                    ->values()
                                    ->all();
                            @endphp
                            <div class="w-full space-y-4">
                                <div
                                    class="rounded-[10px] border border-neutral-200 bg-neutral-50 p-4 dark:border-white/[0.08] dark:bg-white/[0.05]">
                                    <form wire:submit="selectExistingPrivateKey"
                                        class="flex flex-col gap-3 sm:flex-row sm:items-end">
                                        <div class="min-w-0 flex-1">
                                            <x-forms.listbox id="selectedExistingPrivateKey"
                                                label="Existing SSH key" :options="$privateKeyOptions" :tooltip="false" />
                                        </div>
                                        <x-forms.button type="submit">Use selected key</x-forms.button>
                                    </form>
                                </div>
                                <div class="relative py-1">
                                    <div class="absolute inset-0 flex items-center" aria-hidden="true">
                                        <div class="w-full border-t border-neutral-200 dark:border-white/[0.07]"></div>
                                    </div>
                                    <div class="relative flex justify-center">
                                        <span
                                            class="bg-[var(--coollabs-base)] px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-400 dark:text-fg-faint">
                                            Or
                                        </span>
                                    </div>
                                </div>
                            </div>
                        @endif
                        <div class="grid w-full grid-cols-1 gap-3 lg:grid-cols-2">
                            <button type="button"
                                class="group flex h-full min-h-28 items-start gap-3 rounded-[10px] border border-neutral-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-px hover:border-neutral-300 hover:shadow-md dark:border-white/[0.08] dark:bg-white/[0.05] dark:hover:border-white/[0.14]"
                                wire:target="setPrivateKey('own')" wire:click="setPrivateKey('own')">
                                <span
                                    class="flex size-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-fg-dim">
                                    <x-reicon name="keys" class="size-4" />
                                </span>
                                <span class="min-w-0">
                                    <span class="block text-[13px] font-semibold">Use existing key</span>
                                    <span class="mt-0.5 block text-[12px] leading-5 text-neutral-500 dark:text-fg-dim">
                                        Paste a private key you already manage.
                                    </span>
                                </span>
                            </button>
                            <button type="button"
                                class="group flex h-full min-h-28 items-start gap-3 rounded-[10px] border border-neutral-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-px hover:border-neutral-300 hover:shadow-md dark:border-white/[0.08] dark:bg-white/[0.05] dark:hover:border-white/[0.14]"
                                wire:target="setPrivateKey('create')" wire:click="setPrivateKey('create')">
                                <span
                                    class="flex size-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-fg-dim">
                                    <x-reicon name="plus" class="size-4" />
                                </span>
                                <span class="min-w-0">
                                    <span class="block text-[13px] font-semibold">Generate new key</span>
                                    <span class="mt-0.5 block text-[12px] leading-5 text-neutral-500 dark:text-fg-dim">
                                        Create an ED25519 key pair in Coolify.
                                    </span>
                                </span>
                            </button>
                        </div>
                    </x-slot:actions>
                    <x-slot:explanation>
                        <p>
                            <x-highlighted text="SSH Key Authentication:" /> Uses public-key cryptography for secure,
                            password-less server access.
                        </p>
                        <p>
                            <x-highlighted text="Public Key Deployment:" /> Add the public key to your server's
                            <code
                                class="text-xs bg-coolgray-300 dark:bg-coolgray-400 px-1 py-0.5 rounded">~/.ssh/authorized_keys</code>
                            file.
                        </p>
                        <p>
                            <x-highlighted text="Key Generation:" /> Coolify generates ED25519 keys by default for optimal
                            security and performance.
                        </p>
                    </x-slot:explanation>
                </x-boarding-step>
            @elseif ($currentState === 'create-private-key')
                <x-boarding-progress :currentStep="2" />
                <x-boarding-step title="SSH Key Configuration">
                    <x-slot:question>
                        Configure your SSH key for server authentication.
                    </x-slot:question>
                    <x-slot:actions>
                        <form wire:submit='savePrivateKey' class="flex flex-col w-full gap-4">
                            <x-forms.input required placeholder="e.g., production-server-key" label="Key Name"
                                id="privateKeyName" />
                            <x-forms.input placeholder="Optional: Note what this key is used for" label="Description"
                                id="privateKeyDescription" />
                            @if ($privateKeyType === 'create')
                                <x-forms.textarea required readonly label="Private Key" id="privateKey" rows="8" />
                                <x-forms.textarea rows="7" readonly label="Public Key" id="publicKey" />
                            @else
                                <x-forms.textarea required placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" label="Private Key"
                                    id="privateKey" rows="8" />
                            @endif
                            @if ($privateKeyType === 'create')
                                <div class="p-4 bg-warning/10 border border-warning rounded-lg">
                                    <div class="flex gap-3">
                                        <svg class="size-5 text-warning flex-shrink-0 mt-0.5" xmlns="http://www.w3.org/2000/svg"
                                            viewBox="0 0 20 20" fill="currentColor">
                                            <path fill-rule="evenodd"
                                                d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z"
                                                clip-rule="evenodd" />
                                        </svg>
                                        <div>
                                            <p class="font-bold text-warning mb-1">Action Required</p>
                                            <p class="text-sm dark:text-white text-black">
                                                Copy the public key above and add it to your server's
                                                <code
                                                    class="text-xs bg-coolgray-300 dark:bg-coolgray-400 px-1 py-0.5 rounded">~/.ssh/authorized_keys</code>
                                                file.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            @endif
                            <x-forms.button type="submit" class="w-full lg:w-auto">Save SSH Key</x-forms.button>
                        </form>
                    </x-slot:actions>
                    <x-slot:explanation>
                        <p>
                            <x-highlighted text="Key Storage:" /> Private keys are encrypted at rest in Coolify's database.
                        </p>
                        <p>
                            <x-highlighted text="Public Key Distribution:" /> Deploy the public key to
                            <code
                                class="text-xs bg-coolgray-300 dark:bg-coolgray-400 px-1 py-0.5 rounded">~/.ssh/authorized_keys</code>
                            on your target server for the specified user.
                        </p>
                        <p>
                            <x-highlighted text="Key Format:" /> Supports ED25519, ECDSA, and RSA (2048 bits or more) key types in OpenSSH
                            format.
                        </p>
                    </x-slot:explanation>
                </x-boarding-step>
            @elseif ($currentState === 'create-server')
                <x-boarding-progress :currentStep="2" />
                <x-boarding-step title="Server Configuration">
                    <x-slot:question>
                        Provide connection details for your remote server.
                    </x-slot:question>
                    <x-slot:actions>
                        <form wire:submit='saveServer' class="flex flex-col w-full gap-4">
                            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <x-forms.input required placeholder="e.g., production-app-server" label="Server Name"
                                    id="remoteServerName" wire:model="remoteServerName" />
                                <x-forms.input required placeholder="IP address or hostname" label="IP Address/Hostname"
                                    id="remoteServerHost" wire:model="remoteServerHost" />
                            </div>
                            <x-forms.input placeholder="Optional: Note what this server hosts" label="Description"
                                id="remoteServerDescription" wire:model="remoteServerDescription" />

                            <x-forms.collapsible title="Advanced Settings"
                                content-class="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                <x-forms.input placeholder="Default: 22" label="SSH Port" type="number"
                                    id="remoteServerPort" wire:model="remoteServerPort" />
                                <div>
                                    <x-forms.input placeholder="Default: root" label="SSH User" id="remoteServerUser"
                                        wire:model="remoteServerUser" />
                                </div>
                            </x-forms.collapsible>
                            <x-forms.button type="submit" class="w-full lg:w-auto">Validate Connection</x-forms.button>
                        </form>
                    </x-slot:actions>
                </x-boarding-step>
            @elseif ($currentState === 'validate-server')
                <x-boarding-progress :currentStep="2" />
                <x-boarding-step title="Server Validation">
                    <x-slot:question>
                        Coolify will automatically install Docker {{ $minDockerVersion }}+ if not present.
                    </x-slot:question>
                    <x-slot:actions>
                        <div class="flex w-full flex-col gap-4">
                            <div
                                class="overflow-hidden rounded-[10px] border border-neutral-200 dark:border-white/[0.08]">
                                <div
                                    class="border-b border-neutral-200 px-4 py-2.5 dark:border-white/[0.08]">
                                    <p
                                        class="text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-400 dark:text-fg-faint">
                                        Validation checkpoints
                                    </p>
                                </div>
                                <div class="divide-y divide-neutral-200 dark:divide-white/[0.07]">
                                    @foreach ([
                                        ['icon' => 'keys', 'title' => 'Test SSH connection', 'description' => 'Verify key-based authentication'],
                                        ['icon' => 'servers', 'title' => 'Check OS compatibility', 'description' => 'Verify supported Linux distribution'],
                                        ['icon' => 'layers', 'title' => 'Install Docker Engine', 'description' => 'Auto-install if version '.$minDockerVersion.'+ not found'],
                                        ['icon' => 'globe', 'title' => 'Configure network', 'description' => 'Set up Docker networks and proxy'],
                                    ] as $validationCheckpoint)
                                        <x-checkpoint-item :icon="$validationCheckpoint['icon']"
                                            :title="$validationCheckpoint['title']"
                                            :description="$validationCheckpoint['description']" status="idle" />
                                    @endforeach
                                </div>
                            </div>

                            @if ($prerequisiteInstallAttempts > 0)
                                <section class="application-settings-section">
                                    <header>
                                        <div class="flex items-center gap-2">
                                            <h3>Installing prerequisites</h3>
                                        </div>
                                    </header>
                                    <div class="application-settings-section-body">
                                        <livewire:activity-monitor header="Prerequisites installation logs"
                                            :showWaiting="false" />
                                    </div>
                                </section>
                            @endif

                            <x-process-dialog closeWithX size="xl">
                                <x-slot:title>Server validation</x-slot:title>
                                <x-slot:content>
                                    <livewire:server.validate-and-install :server="$this->createdServer" />
                                </x-slot:content>
                                <x-forms.button @click="processDialogOpen = true" class="w-full justify-center"
                                    wire:click.prevent="installServer" isHighlighted>
                                    Start validation
                                </x-forms.button>
                            </x-process-dialog>
                        </div>
                    </x-slot:actions>
                    <x-slot:explanation>
                        <p>
                            <x-highlighted text="Automated Setup:" /> Coolify installs Docker Engine, Docker Compose, and
                            configures system requirements automatically.
                        </p>
                        <p>
                            <x-highlighted text="Version Requirements:" /> Minimum Docker Engine {{ $minDockerVersion }}.x
                            required.
                            <a target="_blank" class="underline hover:text-coollabs"
                                href="https://docs.docker.com/engine/install/#server">Manual installation guide</a>
                        </p>
                        <p>
                            <x-highlighted text="System Configuration:" /> Sets up Docker networks, proxy configuration, and
                            resource monitoring.
                        </p>
                    </x-slot:explanation>
                </x-boarding-step>
            @elseif ($currentState === 'create-project')
                <x-boarding-progress :currentStep="3" />
                <x-boarding-step title="Project Setup">
                    <x-slot:question>
                        @if ($projects && $projects->count() > 0)
                            You have existing projects. Select one or create a new project to organize your resources.
                        @else
                            Create your first project to organize applications, databases, and services.
                        @endif
                    </x-slot:question>
                    <x-slot:actions>
                        <div class="w-full space-y-4">
                            <x-forms.button class="w-full justify-center"
                                wire:click="createNewProject" isHighlighted>
                                Create "My First Project"
                            </x-forms.button>

                            @if ($projects && $projects->count() > 0)
                                @php
                                    $projectOptions = $projects
                                        ->map(fn ($project) => [
                                            'value' => $project->id,
                                            'label' => $project->name,
                                        ])
                                        ->values()
                                        ->all();
                                @endphp
                                <div class="relative">
                                    <div class="absolute inset-0 flex items-center">
                                        <div class="w-full border-t border-neutral-300 dark:border-coolgray-400"></div>
                                    </div>
                                    <div class="relative flex justify-center text-sm">
                                        <span class="px-2 text-neutral-500 dark:text-neutral-400">Or use existing</span>
                                    </div>
                                </div>
                                <form wire:submit="selectExistingProject"
                                    class="flex flex-col gap-3 sm:flex-row sm:items-end">
                                    <div class="min-w-0 flex-1">
                                        <x-forms.listbox id="selectedProject" label="Existing project"
                                            :options="$projectOptions" />
                                    </div>
                                    <x-forms.button type="submit">Use selected project</x-forms.button>
                                </form>
                            @endif
                        </div>
                    </x-slot:actions>
                </x-boarding-step>
            @elseif ($currentState === 'create-resource')
                <x-boarding-progress :currentStep="3" />
                <div class="w-full max-w-3xl">
                    <div class="mb-6 text-center">
                        <div
                            class="mx-auto mb-4 flex size-12 items-center justify-center rounded-[10px] border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <x-reicon name="check-circle" class="size-6" />
                        </div>
                        <h1 class="text-2xl! font-semibold!">Setup complete</h1>
                        <p class="mt-1 text-[13px] text-neutral-500 dark:text-fg-dim">
                            Your server is connected and ready. Start deploying your first resource.
                        </p>
                    </div>

                    <div
                        class="overflow-hidden rounded-[10px] border border-neutral-200 dark:border-white/[0.08]">
                        <div class="border-b border-neutral-200 px-4 py-2.5 dark:border-white/[0.08]">
                            <p
                                class="text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-400 dark:text-fg-faint">
                                What's configured
                            </p>
                        </div>
                        <div class="divide-y divide-neutral-200 dark:divide-white/[0.07]">
                            <x-checkpoint-item status="success" title="Server: {{ $createdServer->name }}"
                                :description="$createdServer->ip" />
                            <x-checkpoint-item status="success" title="Project: {{ $createdProject->name }}"
                                description="Production environment ready" />
                            <x-checkpoint-item status="success" title="Docker Engine"
                                description="Installed and running" />
                        </div>
                    </div>

                    <div class="mt-5 flex flex-col items-center gap-4">
                        <x-forms.button class="justify-center px-6" wire:click="showNewResource" isHighlighted>
                            Deploy your first resource
                        </x-forms.button>
                        <div
                            class="inline-flex flex-wrap items-center justify-center gap-0.5 rounded-lg border border-neutral-200 bg-neutral-50 p-0.5 dark:border-white/[0.08] dark:bg-white/[0.05]">
                            <button type="button" wire:click="skipBoarding"
                                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-neutral-500 transition-colors hover:bg-white hover:text-coollabs dark:text-fg-dim dark:hover:bg-white/[0.06] dark:hover:text-brand-light">
                                <x-reicon name="arrow-right" class="size-3.5 shrink-0" />
                                Go to dashboard
                            </button>
                            <x-modal-input title="Need Help?">
                                <x-slot:content>
                                    <button type="button"
                                        class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-neutral-500 transition-colors hover:bg-white hover:text-coollabs dark:text-fg-dim dark:hover:bg-white/[0.06] dark:hover:text-brand-light">
                                        <x-reicon name="feedback" class="size-3.5 shrink-0" />
                                        Contact support
                                    </button>
                                </x-slot:content>
                                <livewire:help />
                            </x-modal-input>
                        </div>
                    </div>
                </div>
            @endif
        </div>

        @if (!in_array($currentState, ['create-resource', 'openstead-deploy'], true))
            <div class="mx-auto mt-6 flex w-full max-w-3xl flex-col items-center gap-3">
                <div
                    class="inline-flex flex-wrap items-center justify-center gap-0.5 rounded-lg border border-neutral-200 bg-neutral-50 p-0.5 dark:border-white/[0.08] dark:bg-white/[0.05]">
                    <button type="button" wire:click="skipBoarding"
                        class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-neutral-500 transition-colors hover:bg-white hover:text-coollabs dark:text-fg-dim dark:hover:bg-white/[0.06] dark:hover:text-brand-light">
                        <x-reicon name="arrow-right" class="size-3.5 shrink-0" />
                        Skip setup
                    </button>
                    @unless (in_array($currentState, ['welcome', 'explanation', 'select-server-type'], true))
                    <button type="button" wire:click="restartBoarding"
                        class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-neutral-500 transition-colors hover:bg-white hover:text-coollabs dark:text-fg-dim dark:hover:bg-white/[0.06] dark:hover:text-brand-light">
                        <x-reicon name="restart" class="size-3.5 shrink-0" />
                        Restart
                    </button>
                    @endunless
                    <x-modal-input title="Need Help?">
                        <x-slot:content>
                            <button type="button"
                                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-neutral-500 transition-colors hover:bg-white hover:text-coollabs dark:text-fg-dim dark:hover:bg-white/[0.06] dark:hover:text-brand-light">
                                <x-reicon name="feedback" class="size-3.5 shrink-0" />
                                Contact support
                            </button>
                        </x-slot:content>
                        <livewire:help />
                    </x-modal-input>
                </div>
            </div>
        @endif
    </section>
