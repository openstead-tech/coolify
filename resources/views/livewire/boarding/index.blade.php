@assets
    <script type="module" src="{{ asset('js/openstead-managed-placement.js') }}"></script>
@endassets
<x-slot:title>New project | Openstead</x-slot>
<section class="application-settings-form flex w-full justify-center py-6">
    @if (request()->query('step') === 'openstead-service' || request()->query('service'))
        <x-openstead-service />
    @else
        <x-openstead-deployments />
    @endif
</section>
