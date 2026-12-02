@assets
    <script type="module" src="{{ asset('js/openstead-workspace-switcher.js').'?v='.substr(sha1_file(public_path('js/openstead-workspace-switcher.js')), 0, 12) }}"></script>
@endassets

<details data-openstead-workspace-switcher class="relative min-w-0">
    <summary aria-label="Switch workspace" class="flex h-9 w-full cursor-pointer list-none items-center gap-1.5 rounded-lg px-1.5 text-left hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden dark:hover:bg-white/5">
        <span data-workspace-initial aria-hidden="true" class="grid size-5 shrink-0 place-items-center rounded-md bg-neutral-200 text-[11px] font-semibold dark:bg-white/10">O</span>
        <span data-workspace-name class="min-w-0 truncate text-[13px] font-semibold">Workspace</span>
        <x-reicon name="chevron-down" class="size-3 shrink-0 text-neutral-500 dark:text-fg-dim" />
    </summary>
    <div class="listbox-panel z-[90]! min-w-52! max-w-[min(18rem,calc(100vw-4.25rem))]!">
        <p data-workspace-feedback role="status" class="px-2 py-1.5 text-xs text-neutral-500 empty:hidden dark:text-fg-dim"></p>
        <div data-workspace-options></div>
        <a href="{{ route('onboarding', ['step' => 'openstead-workspace', 'tab' => 'new-team']) }}"
            class="listbox-option mt-1 border-t border-neutral-200 dark:border-white/10">
            <x-reicon name="plus" class="size-3.5 shrink-0" />
            New team
        </a>
    </div>
</details>
