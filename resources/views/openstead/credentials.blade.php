@extends('openstead.layout')

@section('breadcrumb', $service['name'])

@section('managedContent')
    <x-section-heading title="Connection credentials" />
    <dl class="mb-4 grid gap-2">
        @foreach (['host' => 'Host', 'port' => 'Port', 'user' => 'User', 'password' => 'Password', 'database' => 'Database', 'url' => 'Connection URL'] as $key => $label)
            @isset($credentials[$key])
                <div><dt class="text-neutral-500">{{ $label }}</dt><dd><code class="break-all">{{ $credentials[$key] }}</code></dd></div>
            @endisset
        @endforeach
    </dl>
    <a class="button" href="{{ route('openstead.service', ['service' => $service['id'], 'section' => 'connections', 'workspace' => $console['selected']]) }}">Hide credentials</a>
@endsection
