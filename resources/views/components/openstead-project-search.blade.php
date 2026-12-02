@props(['label', 'model' => null])

<div {{ $attributes->class(['openstead-project-search']) }}>
    <x-reicon name="search" class="openstead-project-field-icon" />
    <input
        type="search"
        class="openstead-project-field"
        aria-label="{{ $label }}"
        placeholder="{{ $label }}…"
        @if ($model)
            x-ref="serviceSearch" x-model="{{ $model }}"
            x-on:keydown.escape="if ({{ $model }}) { {{ $model }} = ''; $event.stopPropagation() }"
        @else
            data-project-search
        @endif
    >
    <button
        type="button"
        class="openstead-project-search-clear"
        aria-label="Clear search"
        @if ($model)
            x-show="{{ $model }}" x-cloak x-on:click="{{ $model }} = ''; $refs.serviceSearch.focus()"
        @else
            data-project-search-clear hidden
        @endif
    >
        <x-reicon name="x" class="size-3.5" />
    </button>
</div>
