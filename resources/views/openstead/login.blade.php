@extends('layouts.base')

@section('body')
    @parent
    <main class="flex min-h-screen items-center justify-center px-5">
        <div class="w-full max-w-sm">
            <h1 class="mb-2 text-2xl font-semibold">Openstead</h1>
            <p class="mb-6 text-sm text-neutral-500">Sign in to manage your applications and databases.</p>
            @if (session('notice'))
                <p role="alert" class="mb-4">{{ session('notice') }}</p>
            @endif
            @if ($errors->any())
                <p role="alert" class="mb-4">{{ $errors->first() }}</p>
            @endif
            <form class="flex flex-col gap-4" method="post" action="{{ route('openstead.login') }}">
                @csrf
                <label class="flex flex-col gap-1.5">Email
                    <input class="input" type="email" name="email" autocomplete="username" required>
                </label>
                <label class="flex flex-col gap-1.5">Password
                    <input class="input" type="password" name="password" autocomplete="current-password" required>
                </label>
                <button type="submit" class="button button-primary">Login</button>
            </form>
        </div>
    </main>
@endsection
