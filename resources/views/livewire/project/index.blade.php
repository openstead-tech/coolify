<div class="application-settings-form w-full">
    @if (request()->filled('project'))
        <x-slot:title>Project | Openstead</x-slot:title>
        @include('livewire.project.partials.openstead-project-overview', [
            'scope' => request()->filled('environment') ? 'environment' : 'project',
        ])
    @else
        <x-slot:title>Projects | Openstead</x-slot:title>
        <x-openstead-projects />
    @endif
</div>
