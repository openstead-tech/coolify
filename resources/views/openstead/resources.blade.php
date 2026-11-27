@forelse ($services as $resource)
    <a href="{{ route('openstead.service', ['service' => $resource['id'], 'workspace' => $console['selected']]) }}"
        class="flex items-center gap-3 border-b border-black/[0.06] px-3 py-2 hover:bg-neutral-100 dark:border-white/[0.08] dark:hover:bg-white/[0.05]">
        <div class="resource-glyph flex size-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500">
            <x-reicon :name="in_array($resource['kind'], ['postgres', 'mysql', 'redis'], true) ? 'database' : 'grid'" class="size-4" />
        </div>
        <strong class="grow truncate text-[13px]">{{ $resource['name'] }}</strong>
        <span class="text-neutral-500">{{ $resource['kind'] }}</span>
        <span class="text-neutral-500">{{ str_replace('_', ' ', $resource['displayStatus']) }}</span>
    </a>
@empty
    <x-empty title="No resources yet" description="Applications, databases, and services in this environment appear here." icon-name="grid" size="sm" />
@endforelse
