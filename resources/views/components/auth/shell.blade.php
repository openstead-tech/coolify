@props([
    'title',
    'description' => null,
])

<section data-openstead-backdrop="auth" class="auth-shell application-settings-form">
    <div class="auth-shell-content">
        <div class="auth-card">
            <div class="auth-card-heading">
                <div class="flex items-center gap-2.5">
                    <x-openstead-mark class="size-6" />
                    <h1>{{ $title === 'Coolify' ? 'Openstead' : $title }}</h1>
                </div>
                @if ($description)
                    <p>{{ $description }}</p>
                @endif
            </div>

            <div class="auth-card-body">
                {{ $slot }}
            </div>

            @isset($footer)
                <footer class="auth-card-footer">
                    {{ $footer }}
                </footer>
            @endisset
        </div>
    </div>
</section>
