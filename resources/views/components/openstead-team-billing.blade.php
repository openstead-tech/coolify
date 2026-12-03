<div data-openstead-billing class="flex min-w-0 flex-col gap-6" hidden>
    <p data-billing-access class="text-sm text-neutral-500 dark:text-fg-dim" hidden>
        Only workspace owners and admins can manage billing.
    </p>
    <div data-billing-content class="flex min-w-0 flex-col gap-6" hidden>
        <x-application.settings-section title="Subscription">
            <x-slot:actions>
                <x-forms.button type="button" data-billing-portal hidden>Manage subscription</x-forms.button>
            </x-slot:actions>
            <p data-billing-subscription class="text-sm"></p>
            <p data-billing-sandbox class="text-xs text-neutral-500 dark:text-fg-dim" hidden>Stripe sandbox</p>
        </x-application.settings-section>

        <x-application.settings-section title="Pro trial" data-billing-trial hidden>
            <p data-billing-trial-status class="text-sm"></p>
            <p data-billing-trial-usage class="text-sm text-neutral-500 dark:text-fg-dim"></p>
            <x-forms.button type="button" data-billing-trial-unlock hidden>Unlock Full Trial</x-forms.button>
        </x-application.settings-section>

        <x-application.settings-section title="Plans" aria-label="Plans">
            <div class="grid gap-4 sm:grid-cols-2">
                @foreach (['hobby' => 'Hobby', 'pro' => 'Pro'] as $id => $name)
                    <article data-billing-plan="{{ $id }}"
                        class="min-w-0 rounded-[10px] border border-neutral-200 bg-neutral-50 p-4 dark:border-white/[0.08] dark:bg-white/[0.05]">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h4 class="text-sm font-semibold">{{ $name }}</h4>
                            <x-status-badge label="Current plan" type="success" data-billing-current hidden />
                        </div>
                        <div class="mt-2 flex flex-wrap items-end gap-1.5">
                            <span data-billing-price class="text-2xl font-semibold tracking-tight"></span>
                            <span class="pb-0.5 text-[12px] text-neutral-500 dark:text-fg-dim">per month</span>
                        </div>
                        <dl data-billing-allowances class="mt-3 divide-y divide-neutral-200 dark:divide-white/[0.07]"></dl>
                        @if ($id === 'pro')
                            <x-forms.button type="button" isHighlighted data-billing-checkout class="mt-4" hidden>
                                Upgrade to Pro
                            </x-forms.button>
                            <x-forms.button type="button" data-billing-sandbox-checkout class="mt-4" hidden>
                                Open test checkout
                            </x-forms.button>
                        @endif
                    </article>
                @endforeach
            </div>
        </x-application.settings-section>

        <x-application.settings-section title="Included usage" aria-label="Included usage">
            <p class="text-xs text-neutral-500 dark:text-fg-dim">
                Each workspace is a team with its own plan. Members and pending invitations use seats. Build minutes and Hobby runtime hours reset monthly (UTC).
            </p>
            <p data-billing-seats class="text-xs text-neutral-500 dark:text-fg-dim" hidden></p>
            <div data-billing-usage></div>
        </x-application.settings-section>
    </div>
</div>
