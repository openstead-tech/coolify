<div>
    <x-slot:title>New resource | Openstead</x-slot>
    <x-empty title="Create a managed resource" icon-name="grid">
        <x-slot:contents>
            <a href="{{ route('onboarding', ['step' => 'openstead-deploy']) }}" class="button button-highlighted">New resource</a>
        </x-slot:contents>
    </x-empty>
</div>
