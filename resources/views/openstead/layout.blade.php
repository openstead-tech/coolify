@extends('layouts.base')

@section('body')
    @parent
    <div x-data="{ menu: false }" class="app-shell">
        <header class="app-topbar sticky top-0 z-50 flex h-12 items-center bg-white/95 dark:bg-panel/95 backdrop-blur">
            <a href="{{ route('dashboard') }}" class="app-topbar-brand flex h-full w-56 shrink-0 items-center px-4 text-[15px] font-semibold tracking-tight">Openstead</a>
            <div class="flex h-full min-w-0 flex-1 items-center gap-3 border-b border-black/[0.06] px-3 dark:border-white/[0.04]">
                <form action="{{ route('dashboard') }}">
                    <select class="input" name="workspace" aria-label="Workspace" onchange="this.form.submit()">
                        @foreach ($console['workspaces'] as $workspace)
                            <option value="{{ $workspace['id'] }}" @selected($workspace['id'] === $console['selected'])>{{ $workspace['name'] }}</option>
                        @endforeach
                    </select>
                </form>
                <span class="truncate text-sm text-neutral-500">@yield('breadcrumb', 'Dashboard')</span>
                <button type="button" class="button ml-auto lg:hidden" @click="menu = !menu" :aria-expanded="menu">Menu</button>
            </div>
        </header>
        <aside class="app-sidebar fixed top-12 bottom-0 left-0 z-40 w-56 flex-col border-r border-black/[0.06] dark:border-white/[0.04] lg:flex"
            :class="menu ? 'flex' : 'hidden'" x-on:keydown.escape.window="menu = false">
            <nav class="flex grow flex-col gap-1 p-3" aria-label="Workspace navigation">
                <a href="{{ route('dashboard', ['workspace' => $console['selected']]) }}"
                    @class(['menu-item', 'menu-item-active' => request()->routeIs('dashboard')]) @if (request()->routeIs('dashboard')) aria-current="page" @endif>
                    <span class="menu-item-icon"><x-reicon name="dashboard" class="size-4" /></span> Dashboard
                </a>
                @if (isset($service) && $service['projectId'])
                    <a href="{{ route('openstead.project', ['project' => $service['projectId'], 'workspace' => $console['selected']]) }}" class="menu-item">
                        <span class="menu-item-icon"><x-reicon name="projects" class="size-4" /></span> Back to project
                    </a>
                @endif
                <div class="mt-auto border-t border-black/[0.06] pt-3">
                    <span class="block truncate px-2 text-sm font-medium">{{ $console['profile']['name'] ?: $console['profile']['email'] }}</span>
                    <form method="post" action="{{ route('openstead.logout') }}" class="mt-2 px-2">
                        @csrf
                        <button class="button" type="submit">Sign out</button>
                    </form>
                </div>
            </nav>
        </aside>
        <main class="app-main min-h-screen bg-neutral-50 px-5 py-6 sm:px-8 lg:ml-56 lg:px-10 lg:pb-10 dark:bg-app">
            <div class="mx-auto w-full max-w-[1400px]">
                @if (session('notice'))
                    <p role="status" class="mb-4">{{ session('notice') }}</p>
                @endif
                @yield('managedContent')
            </div>
        </main>
    </div>
@endsection
