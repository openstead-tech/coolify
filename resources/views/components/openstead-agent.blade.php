@assets
    <script type="module" src="{{ asset('js/openstead-agent.js').'?v='.substr(sha1_file(public_path('js/openstead-agent.js')).sha1_file(public_path('js/openstead-agent-chat.js')), 0, 12) }}"></script>
@endassets

<section data-openstead-agent wire:ignore class="openstead-agent" aria-labelledby="openstead-agent-title">
    <div class="openstead-agent-layout">
        <header class="openstead-agent-intro">
            <img class="openstead-agent-mark" src="{{ asset('images/brand/openstead-mark.svg') }}" alt="" width="29" height="29">
            @php($firstName = \Illuminate\Support\Str::of(auth()->user()?->name ?? '')->trim()->before(' '))
            <h1 id="openstead-agent-title">
                @if ($firstName->isNotEmpty())
                    Hi {{ $firstName }},<br>
                @endif
                What would you like to do?
            </h1>
            <button type="button" class="openstead-agent-connect" data-agent-open-mcp>
                Connect your agent <span>Claude Code · Cursor · Codex</span>
            </button>
        </header>

        {{-- ChatCN Conversation and Scroll to bottom adapted for Blade.
             https://chatcn.dev/docs/license --}}
        <div class="openstead-agent-transcript" data-agent-transcript hidden>
            <div class="openstead-agent-scroll" data-agent-scroll tabindex="0" aria-label="Deployment conversation">
                <div data-agent-result class="openstead-agent-thread" role="log" aria-label="Messages"></div>
            </div>
            <button type="button" class="openstead-agent-latest" data-agent-latest hidden>
                <x-reicon name="chevron-down" class="size-4" />
                Latest message
            </button>
        </div>

        <div class="openstead-agent-dock">
            {{-- Adapted from ChatCN Prompt input. https://chatcn.dev/docs/components/prompt-input --}}
            <form data-agent-composer class="openstead-agent-composer">
                <label class="sr-only" for="openstead-agent-question">Ask a deployment question</label>
                <textarea id="openstead-agent-question" name="question" rows="2" maxlength="500"
                    aria-describedby="openstead-agent-note" placeholder="Ask about a deployment…"></textarea>
                <div class="openstead-agent-toolbar">
                    <details data-agent-context class="openstead-agent-context">
                        <summary>
                            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true">
                                <rect x="3" y="3" width="5" height="5" rx="1"/><rect x="12" y="3" width="5" height="5" rx="1"/>
                                <rect x="3" y="12" width="5" height="5" rx="1"/><rect x="12" y="12" width="5" height="5" rx="1"/>
                            </svg>
                            <span data-agent-context-name>Apps</span>
                            <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" aria-hidden="true">
                                <path d="m3 4.5 3 3 3-3" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                        </summary>
                        <div data-agent-picker class="openstead-agent-picker">
                            <label for="openstead-agent-workspace">Workspace</label>
                            <select id="openstead-agent-workspace" name="workspace" class="input" disabled></select>
                            <label for="openstead-agent-service">Service</label>
                            <select id="openstead-agent-service" name="service" class="input" disabled></select>
                            <label for="openstead-agent-deployment">Failed deployment</label>
                            <select id="openstead-agent-deployment" name="deployment" class="input" disabled></select>
                        </div>
                    </details>
                    <button type="button" class="openstead-agent-provider" data-agent-provider data-agent-open-provider>
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true">
                            <path d="M2 8h4m0 0 4-4h4m-8 4 4 4h4m-2-10 2 2-2 2m0 4 2 2-2 2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                        <span data-agent-provider-label>OpenRouter</span>
                    </button>
                    <button class="openstead-agent-send" type="submit" aria-label="Send question" disabled>
                        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                            <path d="M10 16V4M5 9l5-5 5 5" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                    </button>
                    <button type="button" class="openstead-agent-send" data-agent-stop aria-label="Stop waiting for reply" hidden>
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.2" /></svg>
                    </button>
                </div>
            </form>
            {{-- ChatCN Suggestions, card variant. https://chatcn.dev/docs/components/suggestions --}}
            <div class="openstead-agent-suggestions" aria-label="Suggested actions">
                @foreach ([
                    'context' => ['Choose an app', 'Find a deployment to investigate', 'layers'],
                    'diagnosis' => ['Diagnose a failure', 'See what caused the last failed deploy', 'activity'],
                    'repair' => ['Review a fix', 'Inspect the proposed changes', 'file-content'],
                    'logs' => ['Deployment logs', 'Open the original build output', 'file-content'],
                ] as $action => [$label, $description, $icon])
                    <button type="button" data-agent-action="{{ $action }}">
                        <x-openstead-icon :name="$icon" class="size-4 shrink-0" />
                        <span><strong>{{ $label }}</strong><small>{{ $description }}</small></span>
                    </button>
                @endforeach
            </div>
            <p id="openstead-agent-note" class="openstead-agent-note" data-agent-status role="status">Loading workspace…</p>
        </div>
    </div>
    <dialog data-agent-mcp class="openstead-agent-dialog" aria-labelledby="openstead-mcp-title">
        <header>
            <div>
                <h2 id="openstead-mcp-title">Connect your agent</h2>
                <p>Read your Openstead projects, deployments, and logs from your coding agent.</p>
            </div>
            <form method="dialog"><button type="submit" aria-label="Close agent setup">×</button></form>
        </header>
        <div class="openstead-agent-dialog-body">
            <fieldset class="openstead-agent-client">
                <legend class="sr-only">Setup guide</legend>
                @foreach (['guide' => 'Copy prompt', 'claude' => 'Claude Code', 'cursor' => 'Cursor', 'codex' => 'Codex'] as $client => $name)
                    <label>
                        <input class="sr-only" type="radio" name="openstead-mcp-client" value="{{ $client }}" @checked($client === 'guide')>
                        <span>{{ $name }}</span>
                    </label>
                @endforeach
            </fieldset>
            <p data-agent-mcp-instructions></p>
            <div class="openstead-agent-snippet">
                <pre data-agent-mcp-code></pre>
                <button type="button" data-agent-mcp-copy>Copy</button>
            </div>
            <p data-agent-mcp-workspace></p>
            <div class="openstead-agent-dialog-actions">
                <button type="button" data-agent-mcp-create>Create workspace token</button>
                <a data-agent-mcp-tokens>Manage tokens</a>
                <a href="https://github.com/Layerrail/openstead-mcp" target="_blank" rel="noopener">Local MCP guide ↗</a>
            </div>
            <div data-agent-mcp-secret hidden class="openstead-agent-snippet">
                <p>Copy this read-only token now. It expires in 30 days.</p>
                <output data-agent-mcp-token></output>
                <button type="button" data-agent-mcp-copy-token>Copy token</button>
            </div>
            <p>To deploy from your agent, create a write token in Manage tokens and approve each deployment in your client.</p>
            <p data-agent-mcp-status role="status"></p>
        </div>
    </dialog>
    <dialog data-agent-byok class="openstead-agent-dialog" aria-labelledby="openstead-byok-title">
        <header>
            <div>
                <h2 id="openstead-byok-title">OpenRouter settings</h2>
                <p>Use your own API key for Agent requests. This key is private to your account.</p>
            </div>
            <form method="dialog"><button type="submit" aria-label="Close OpenRouter settings">×</button></form>
        </header>
        <form data-agent-byok-form class="openstead-agent-dialog-body">
            <label for="openstead-byok-key">OpenRouter API key</label>
            <input type="password" id="openstead-byok-key" name="key" class="input" maxlength="160"
                autocomplete="off" autocapitalize="off" spellcheck="false" required>
            <div class="openstead-agent-dialog-actions">
                <button type="submit" data-agent-byok-save>Save key</button>
                <button type="button" data-agent-byok-remove hidden>Remove key</button>
                <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener">OpenRouter keys ↗</a>
            </div>
            <p data-agent-byok-status role="status"></p>
        </form>
    </dialog>
</section>
