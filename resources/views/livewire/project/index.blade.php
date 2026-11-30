<div class="application-settings-form w-full">
    @if (request()->filled('project'))
        <x-slot:title>Project | Openstead</x-slot:title>
        @if (request()->filled('environment'))
            @include('livewire.project.resource.index', ['managed' => true])
        @else
            @include('livewire.project.show', ['managed' => true])
        @endif
    @else
        <x-slot:title>Projects | Openstead</x-slot:title>
        <x-openstead-projects />
    @endif
</div>
