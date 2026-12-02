@php($isService = request()->query('step') === 'openstead-service' || request()->query('service'))
@php($isWorkspace = request()->query('step') === 'openstead-workspace')
<x-slot:title>{{ $isWorkspace ? 'Workspace' : ($isService ? 'Configuration' : 'New resource') }} | Openstead</x-slot>

@if ($isWorkspace)
    <x-openstead-workspace />
@elseif ($isService)
    <x-openstead-service />
@else
    @assets
        <script type="module" src="{{ asset('js/openstead-managed-placement.js').'?v='.substr(sha1_file(public_path('js/openstead-managed-placement.js')).sha1_file(public_path('js/openstead-github-picker.js')), 0, 12) }}"></script>
    @endassets
    <section class="application-settings-form flex w-full justify-center py-6">
        <x-openstead-deployments />
    </section>
@endif
