@props(['name'])

@php
    $paths = [
        'search' => 'M20 20l-4-4 M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z',
        'dashboard' => 'M3.5 3.5h17v17h-17z M7 14.5l3-4 3 2 4-5',
        'projects' => 'M3.5 7h6l2-3h9v15h-17z M7 11h10 M7 15h6',
        'graph' => 'M3 12h4l3-6 4 12 3-6h4',
        'analytics' => 'M4 4v16h16 M8 15l4-4 3 2 5-6',
        'shield-alert' => 'M12 3l7 3v6c0 4-3 6.5-7 9-4-2.5-7-5-7-9V6z M12 8v5m0 3v.1',
        'integrations' => 'M10 14l4-4 M8 16l-2 2m12-12-2 2 M9 13l-3-3 4-4 3 3m2 2 3 3-4 4-3-3',
        'link' => 'M10 14l4-4 M14 6l2-2a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0 M10 18l-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0',
        'sources' => 'M6 6v12m0-7c7 0 12 1 12-5 M4 4h4v4H4z M4 16h4v4H4z M16 3h4v4h-4z',
        'webhook' => 'M6 6h12v12H6z M3 12h3m12 0h3 M10 10l2 2-2 2m4 0h2',
        'network' => 'M12 8v5m-6 3v-3h12v3 M10 4h4v4h-4z M4 16h4v4H4z M16 16h4v4h-4z',
        'layers' => 'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
        'storages' => 'M4 6l3-3h10l3 3v13l-3 2H7l-3-2z M4 10h16 M8 15h2m4 0h2',
        'variables' => 'M9 4H7v6l-2 2 2 2v6h2 M15 4h2v6l2 2-2 2v6h-2 M10 12h4',
        'grid' => 'M4 4h7v7H4z M14 4h6v7h-6z M4 14h7v6H4z M14 14h6v6h-6z',
        'file-content' => 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
        'teams' => 'M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z M15 4a3 3 0 0 1 0 6 M3 20v-3a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v3z M16 13a4 4 0 0 1 5 4v3h-5',
        'settings' => 'M4 7h16 M4 12h16 M4 17h16 M8 5v4m8 1v4m-6 1v4',
        'subscription' => 'M3 5h18v14H3z M3 9h18 M7 14h4m4 0h2',
        'time-back' => 'M4 11a8 8 0 1 1 2 6 M4 5v6h6 M12 8v4l3 2',
        'danger' => 'M12 3l9 17H3z M12 9v5m0 3v.1',
        'notifications' => 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20h4',
        'appearance' => 'M4 4h16v16H4z M12 4v16 M7.5 8h1m-1 4h1m-1 4h1',
        'profile' => 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M5 20v-1a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1',
        'keys' => 'M14 4a5 5 0 1 1-4 8l-6 6v-4l5-5a5 5 0 0 1 5-5Z M15 8h.1',
        'code' => 'M8 7l-5 5 5 5m8-10 5 5-5 5m-2-13-4 16',
        'tags' => 'M3.5 4h7L21 14.5 14.5 21 4 10.5z M8 8h.1',
        'deploy-canvas' => 'M8 7h8m-9 2v6m10-6v6m-9 2h8 M4 4h5v5H4zm11 0h5v5h-5zM4 15h5v5H4zm11 0h5v5h-5z',
        'static' => 'M4 5h16v14H4z M4 9h16 M8 13h8 M8 16h5',
        'private' => 'M5 11h14v9H5z M8 11V8a4 4 0 0 1 8 0v3 M12 15v2',
        'database' => 'M5 7a7 3 0 1 0 14 0 7 3 0 1 0-14 0v10a7 3 0 0 0 14 0V7 M5 12a7 3 0 0 0 14 0',
        'key-value' => 'M8 10h8 M8 14h4 M4 4h16v16H4z M16 14h.1',
        'worker' => 'M13 3 6 13h5l-1 8 8-11h-6z',
        'container-image' => 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9',
        'menu' => 'M4 6h16 M4 12h12 M4 18h16',
        'close' => 'M6 6l12 12 M18 6L6 18',
        'logout' => 'M10 4H4v16h6m4-13 5 5-5 5m-6-5h11',
    ];
@endphp

@if (isset($paths[$name]))
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"
        {{ $attributes->merge(['class' => 'shrink-0']) }}>
        <path d="{{ $paths[$name] }}" />
    </svg>
@else
    <x-reicon :name="$name" {{ $attributes }} />
@endif
