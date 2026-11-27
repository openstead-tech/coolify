@extends('openstead.layout')

@section('breadcrumb', $project['name'])

@section('managedContent')
    <h1 class="mb-4">New resource</h1>
    <form method="post" enctype="multipart/form-data" action="{{ route('openstead.new', ['project' => $project['id']]) }}" class="grid max-w-xl gap-4" x-data="{ kind: 'web' }">
        @csrf
        <input type="hidden" name="workspace" value="{{ $console['selected'] }}">
        <label class="flex flex-col gap-1"><span id="environment-label">Environment</span>
            <select class="input" name="environment" aria-labelledby="environment-label" required>
                @foreach ($project['environments'] as $environment)
                    <option value="{{ $environment['id'] }}">{{ $environment['name'] }}</option>
                @endforeach
            </select>
        </label>
        <label class="flex flex-col gap-1"><span id="resource-kind-label">Resource type</span>
            <select name="kind" class="input" x-model="kind" aria-labelledby="resource-kind-label" required>
                @foreach (['web' => 'Web service', 'static' => 'Static site', 'private' => 'Private service', 'worker' => 'Background worker', 'cron' => 'Cron job', 'postgres' => 'PostgreSQL', 'mysql' => 'MySQL', 'redis' => 'Key Value'] as $kind => $label)
                    <option value="{{ $kind }}">{{ $label }}</option>
                @endforeach
            </select>
        </label>
        <label class="flex flex-col gap-1">Name<input class="input" name="name" maxlength="63" required></label>
        <div class="grid gap-3" x-show="!['postgres', 'mysql', 'redis'].includes(kind)">
            <label class="flex flex-col gap-1">Public Git repository<input class="input" type="url" name="repository"></label>
            <label class="flex flex-col gap-1">Branch<input class="input" name="branch" value="main"></label>
            <label class="flex flex-col gap-1">Docker image<input class="input" name="image"></label>
            <label class="flex flex-col gap-1">Source archive<input class="input" type="file" name="archive" accept=".zip"></label>
            <label class="flex flex-col gap-1" x-show="['web', 'private'].includes(kind)">Port<input class="input" type="number" name="port" min="1" max="65535"></label>
            <label class="flex flex-col gap-1" x-show="kind === 'static'">Publish directory<input class="input" name="publishDirectory"></label>
            <label class="flex flex-col gap-1" x-show="kind === 'cron'">Schedule<input class="input" name="schedule" placeholder="0 * * * *"></label>
        </div>
        <div><button class="button button-primary" type="submit">Create resource</button></div>
    </form>
@endsection
