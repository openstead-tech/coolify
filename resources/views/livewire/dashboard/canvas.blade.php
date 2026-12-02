<div class="flex h-full flex-col">
    <x-slot:title>
        Dashboard &gt; Canvas | Openstead
    </x-slot>
    @php
        $workspace = request()->query('workspace');
        $project = request()->query('project');
        $environment = request()->query('environment');
        $scope = array_filter([
            'workspace' => is_string($workspace) && \Illuminate\Support\Str::isUuid($workspace) ? $workspace : null,
            'project' => is_string($project) && \Illuminate\Support\Str::isUuid($project) ? $project : null,
            'environment' => is_string($environment) && \Illuminate\Support\Str::isUuid($environment) ? $environment : null,
        ]);
        $list = route(request()->query('from') === 'projects' ? 'project.index' : 'dashboard', $scope);
    @endphp
    <div data-environment-canvas data-mode="openstead" data-poll="15"
        data-empty="No services in this workspace"
        data-view-only="Service connections are managed in Openstead settings."
        data-canvas-scope="{{ $scope['workspace'] ?? 'default' }}" class="relative min-h-0 flex-1" wire:ignore>
        <div data-ec-views class="flex items-center gap-2">
            @if (isset($scope['project']))
                <x-openstead-project-views on-canvas :services-url="$list" />
            @else
                <x-canvas-view-toggle on-canvas :views="['list' => ['List view', 'unordered-list']]"
                    :list-url="$list" :canvas-url="route('dashboard.canvas', $scope)" />
            @endif
        </div>
    </div>
</div>
