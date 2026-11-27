@extends('openstead.layout')

@section('breadcrumb', $project['name'])

@section('managedContent')
    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1>{{ $project['name'] }}</h1>
        @if ($console['workspace']['role'] !== 'viewer')
            <a class="button button-primary" href="{{ route('openstead.new', ['project' => $project['id'], 'workspace' => $console['selected']]) }}">New resource</a>
        @endif
    </div>
    @if ($project['description'])
        <p class="mb-6 text-neutral-500">{{ $project['description'] }}</p>
    @endif
    @foreach ($project['environments'] as $environment)
        <section class="mt-6">
            <x-section-heading :title="$environment['name']" />
            @include('openstead.resources', ['services' => collect($console['services'])->where('projectId', $project['id'])->where('environmentId', $environment['id'])])
        </section>
    @endforeach
    @if (collect($console['services'])->where('projectId', $project['id'])->whereNull('environmentId')->isNotEmpty())
        <section class="mt-6">
            <x-section-heading title="Ungrouped resources" />
            @include('openstead.resources', ['services' => collect($console['services'])->where('projectId', $project['id'])->whereNull('environmentId')])
        </section>
    @endif
@endsection
