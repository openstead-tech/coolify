@extends('openstead.layout')

@section('managedContent')
    @if (isset($console['accessError']))
        <p role="alert">{{ $console['accessError'] }}</p>
    @else
        <section class="@container min-w-0">
            <x-section-heading title="Projects">
                @if ($console['workspace'] && $console['workspace']['role'] !== 'viewer')
                    <x-slot:actions>
                        <details>
                            <summary class="button">New project</summary>
                            <form method="post" action="{{ route('openstead.create-project') }}" class="mt-2 flex flex-wrap items-end gap-2">
                                @csrf
                                <input type="hidden" name="workspace" value="{{ $console['selected'] }}">
                                <label class="flex flex-col gap-1">Name<input class="input" name="name" maxlength="80" required></label>
                                <button type="submit" class="button button-primary">Create</button>
                            </form>
                        </details>
                    </x-slot:actions>
                @endif
            </x-section-heading>
            <div class="overflow-x-auto rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-white/[0.05]">
                <div class="grid grid-cols-[minmax(0,1fr)_7rem] gap-4 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 text-[11px] font-medium text-neutral-500 @2xl:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-fg-faint">
                    <span>Project</span><span>Contents</span><span class="hidden @2xl:block">Description</span>
                </div>
            @forelse ($console['projects'] as $project)
                <article class="relative grid min-h-14 transition-colors last:border-b-0 hover:bg-neutral-50 dark:hover:bg-white/[0.025] grid-cols-[minmax(0,1fr)_7rem] items-center gap-4 border-b border-black/[0.06] px-3 py-2 @2xl:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)] dark:border-white/[0.08]">
                    <a href="{{ route('openstead.project', ['project' => $project['id'], 'workspace' => $console['selected']]) }}" class="absolute inset-0" aria-label="Open {{ $project['name'] }}"></a>
                    <div class="flex min-w-0 items-center gap-3">
                        <div class="resource-glyph flex size-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-500">
                            <x-reicon name="projects" class="size-4" />
                        </div>
                        <p class="truncate text-[13px] font-semibold text-black dark:text-fg">{{ $project['name'] }}</p>
                    </div>
                    <div class="flex items-center gap-3 text-neutral-600 dark:text-fg-dim">
                        <span class="inline-flex items-center gap-1" aria-label="Environments"><x-reicon name="layers" class="size-3.5" />{{ count($project['environments']) }}</span>
                        <span class="inline-flex items-center gap-1" aria-label="Resources"><x-reicon name="grid" class="size-3.5" />{{ collect($console['services'])->where('projectId', $project['id'])->count() }}</span>
                    </div>
                    <p class="hidden truncate text-neutral-500 @2xl:block dark:text-fg-dim">{{ $project['description'] }}</p>
                </article>
            @empty
                <x-empty title="No projects yet" description="Projects in this workspace appear here." icon-name="projects" size="sm" />
            @endforelse
            </div>
        </section>
        @if (collect($console['services'])->whereNull('projectId')->isNotEmpty())
            <section class="mt-8">
                <x-section-heading title="Ungrouped resources" />
                @include('openstead.resources', ['services' => collect($console['services'])->whereNull('projectId')])
            </section>
        @endif
    @endif
@endsection
