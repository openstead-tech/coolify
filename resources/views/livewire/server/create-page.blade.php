<div>
    <x-slot:title>Openstead Managed</x-slot>
    <x-empty title="Openstead Managed" description="Openstead operates the servers for your deployments." icon-name="servers">
        <x-slot:contents>
            <a href="{{ route('onboarding', ['step' => 'openstead-deploy', 'resource' => 'web']) }}" class="button button-highlighted">Import a repository</a>
        </x-slot:contents>
    </x-empty>
</div>
