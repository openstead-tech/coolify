@assets
    <script type="module" src="{{ asset('js/openstead-agent.js').'?v='.substr(sha1_file(public_path('js/openstead-agent.js')), 0, 12) }}"></script>
@endassets

<section data-openstead-agent wire:ignore class="openstead-agent" aria-labelledby="openstead-agent-title">
    <div class="openstead-agent-layout">
        <header class="openstead-agent-intro">
            <div class="openstead-agent-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" stroke-linecap="round" />
                    <circle cx="12" cy="12" r="5" />
                </svg>
            </div>
            @php($firstName = \Illuminate\Support\Str::of(auth()->user()?->name ?? '')->trim()->before(' '))
            <h1 id="openstead-agent-title">
                @if ($firstName->isNotEmpty())
                    Hi {{ $firstName }},<br>
                @endif
                What would you like to do?
            </h1>
            <div class="openstead-agent-suggestions" aria-label="Suggested actions">
                <button type="button" data-agent-action="diagnosis">Why did my last deploy fail?</button>
                <button type="button" data-agent-action="repair">Review a suggested fix</button>
                <button type="button" data-agent-action="logs">Open deployment logs</button>
            </div>
        </header>

        <div data-agent-result class="openstead-agent-thread" aria-live="polite"></div>

        <div class="openstead-agent-dock">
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
                    <span class="openstead-agent-mode" data-agent-mode>Deployment review</span>
                    <button class="openstead-agent-send" type="submit" aria-label="Send question" disabled>
                        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                            <path d="M10 16V4M5 9l5-5 5 5" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                    </button>
                </div>
            </form>
            <p id="openstead-agent-note" class="openstead-agent-note" data-agent-status role="status">Loading workspace…</p>
        </div>
    </div>
</section>
