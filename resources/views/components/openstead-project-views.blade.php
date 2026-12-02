@props(['onCanvas' => false, 'servicesUrl' => null])
@php
    $active = 'rounded-md bg-white px-2.5 py-1.5 text-black shadow-sm dark:bg-white/10 dark:text-fg';
    $other = 'rounded-md px-2.5 py-1.5 text-neutral-600 hover:bg-neutral-200/60 hover:text-black focus-visible:outline-2 focus-visible:outline-accent dark:text-fg-dim dark:hover:bg-white/10 dark:hover:text-fg';
@endphp
<nav aria-label="Project view" class="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 text-xs font-medium dark:border-white/10 dark:bg-panel">
    @if ($onCanvas)
        <a href="{{ $servicesUrl }}" class="{{ $other }}">Services</a>
        <span aria-current="page" class="{{ $active }}">Canvas</span>
    @else
        <span aria-current="page" class="{{ $active }}">Services</span>
        <a :href="canvasHref" class="{{ $other }}">Canvas</a>
    @endif
</nav>
