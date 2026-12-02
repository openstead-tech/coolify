@extends('layouts.base')
@section('body')
    <main data-openstead-backdrop="deploy" class="min-h-screen flex items-center justify-center p-4">
        {{ $slot }}
    </main>
    @parent
@endsection
