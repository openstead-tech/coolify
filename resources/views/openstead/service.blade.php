@extends('openstead.layout')

@section('breadcrumb', $service['name'])

@section('managedContent')
    @php
        $write = $console['workspace']['role'] !== 'viewer';
        $showDeploy = $write && $console['catalog']['capabilities']['deployments'];
        $url = $service['url'];
        $public = is_string($url) && in_array(parse_url($url, PHP_URL_SCHEME), ['http', 'https'], true);
    @endphp
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
            <h1>{{ $service['name'] }}</h1>
            <p class="text-neutral-500">{{ $service['kind'] }} · {{ str_replace('_', ' ', $service['displayStatus']) }}</p>
        </div>
        <div class="flex items-center gap-2">
            @if ($public)
                <a class="button" href="{{ $url }}" target="_blank" rel="noopener noreferrer">Open application</a>
            @endif
            @if ($showDeploy)
                <form method="post" action="{{ route('openstead.action', 'deploy') }}">
                    @include('openstead.action-fields')
                    <button class="button button-primary" type="submit">{{ $service['liveDeploymentId'] ? 'Redeploy' : 'Deploy' }}</button>
                </form>
            @endif
        </div>
    </div>
    <nav aria-label="Resource sections" class="mb-5 border-b border-black/[0.06] pb-3 dark:border-white/[0.08]">
        <x-resource-heading-tabs>
            @foreach ($tabs as $id => $label)
                <a @class(['button shrink-0 whitespace-nowrap', 'button-primary' => $id === $section])
                    href="{{ route('openstead.service', ['service' => $service['id'], 'section' => $id, 'workspace' => $console['selected']]) }}" @if ($id === $section) aria-current="page" @endif>{{ $label }}</a>
            @endforeach
        </x-resource-heading-tabs>
    </nav>
    <section class="min-w-0">
        <x-section-heading :title="$tabs[$section]" />
        @if (! $available)
            <p>This resource data is unavailable.</p>
        @elseif ($section === 'configuration')
            <dl class="mb-4 grid gap-2">
                <div><dt class="text-neutral-500">Type</dt><dd>{{ $service['kind'] }}</dd></div>
                @if ($service['deployedRegion'])
                    <div><dt class="text-neutral-500">Region</dt><dd>{{ $service['deployedRegion'] }}</dd></div>
                @endif
                @foreach (['repository' => 'Repository', 'branch' => 'Branch', 'image' => 'Image', 'databaseVersion' => 'Database version'] as $key => $label)
                    @if (filled($service['configuration'][$key] ?? null))
                        <div><dt class="text-neutral-500">{{ $label }}</dt><dd class="break-all">{{ $service['configuration'][$key] }}</dd></div>
                    @endif
                @endforeach
            </dl>
            @if ($write)
                <form class="mb-6 flex flex-wrap items-end gap-2" method="post" action="{{ route('openstead.action', 'rename') }}">
                    @include('openstead.action-fields')
                    <label class="flex flex-col gap-1">Name<input class="input" name="name" maxlength="63" required value="{{ $service['name'] }}"></label>
                    <button class="button" type="submit">Save</button>
                </form>
                <details class="mt-6">
                    <summary>Danger zone</summary>
                    <form class="mt-3 flex flex-wrap items-end gap-2" method="post" action="{{ route('openstead.action', 'delete') }}">
                        @include('openstead.action-fields')
                        <label class="flex flex-col gap-1">Type {{ $service['name'] }} to confirm<input class="input" name="confirm" required autocomplete="off"></label>
                        <button class="button" type="submit">Delete service</button>
                    </form>
                </details>
            @endif
        @elseif ($section === 'connections')
            <p>{{ $detail['detail'] ?? 'Use the private connection from an application in this workspace.' }}</p>
            @isset($detail['internalHost'])<p class="mt-2 font-mono">{{ $detail['internalHost'] }}</p>@endisset
            @if ($write && ($detail['credentialsAvailable'] ?? false))
                <form method="post" class="mt-4" action="{{ route('openstead.credentials', ['service' => $service['id']]) }}">
                    @include('openstead.action-fields')
                    <button class="button" type="submit">Show credentials</button>
                </form>
            @endif
        @else
            @foreach (($detail['items'] ?? $detail['variables'] ?? []) as $entry)
                <div class="grid gap-1 border-b border-black/[0.06] px-2 py-2 dark:border-white/[0.08]">
                    @if ($section === 'logs')
                        <span class="text-neutral-500">{{ $entry['timestamp'] }} · {{ $entry['source'] }} · {{ $entry['level'] }}</span>
                        <pre class="whitespace-pre-wrap break-all">{{ $entry['message'] }}</pre>
                    @elseif ($section === 'metrics')
                        <span>{{ $entry['timestamp'] }} · CPU {{ $entry['cpuPercent'] }}% · {{ $entry['memoryBytes'] }} bytes RAM</span>
                    @else
                        <span>{{ ($entry['commitMessage'] ?? '') ?: ($entry['trigger'] ?? '') }}{{ $entry['name'] ?? $entry['key'] ?? $entry['kind'] ?? '' }}</span>
                        <span class="text-neutral-500">{{ $entry['status'] ?? '' }} {{ $entry['createdAt'] ?? '' }}</span>
                    @endif
                </div>
            @endforeach
            @if (empty($detail['items']) && empty($detail['variables']))
                <p class="mb-3 text-neutral-500">No entries to display.</p>
            @endif
            @if ($write && in_array($section, ['domains', 'variables'], true))
                <form class="mt-4 flex flex-wrap items-end gap-2" method="post" action="{{ route('openstead.action', $section === 'domains' ? 'domain' : 'variable') }}">
                    @include('openstead.action-fields')
                    <label class="flex flex-col gap-1">{{ $section === 'domains' ? 'Domain' : 'Variable name' }}<input class="input" name="name" required></label>
                    @if ($section === 'variables')
                        <label class="flex flex-col gap-1">Value<input class="input" name="value" type="password" autocomplete="off" required></label>
                    @endif
                    <button class="button" type="submit">Add</button>
                </form>
            @endif
            @if ($section === 'backups' && ($detail['available'] ?? false) && in_array($console['workspace']['role'], ['owner', 'admin'], true))
                <form class="mt-4" method="post" action="{{ route('openstead.action', 'backup') }}">
                    @include('openstead.action-fields')
                    <button class="button" type="submit">Create backup</button>
                </form>
            @endif
        @endif
    </section>
@endsection
