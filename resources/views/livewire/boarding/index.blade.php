@php($isService = request()->query('step') === 'openstead-service' || request()->query('service'))
<x-slot:title>{{ $isService ? 'Configuration' : 'New resource' }} | Openstead</x-slot>

@if ($isService)
    <x-openstead-service />
@else
    @assets
        <script type="module" src="{{ asset('js/openstead-managed-placement.js') }}"></script>
    @endassets
    <section class="application-settings-form flex w-full justify-center py-6">
        <x-openstead-deployments />
    </section>
@endif
