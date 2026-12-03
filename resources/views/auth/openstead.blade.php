@php($renderPreview = config('openstead.preview_only') && request()->getHost() === config('openstead.preview_fallback_host'))
@php($mode = request()->query('mode') ?? match (request()->path()) {
    'register' => 'register',
    'forgot-password' => 'forgot',
    'reset-password' => 'reset',
    'two-factor-challenge' => 'mfa',
    default => 'login',
})
@if ($renderPreview && $mode !== 'invite')
    @php($mode = $mode === 'confirm-code' ? 'confirm-code' : 'email-code')
@endif
<x-layout-simple>
    <x-auth.shell :title="$mode === 'invite' ? 'Workspace invitation' : 'Openstead'"
        :description="$mode === 'invite' ? 'Sign in with the email address that received the invitation.' : 'Sign in to manage your projects and services.'">
        <script type="module" src="{{ asset('js/openstead-auth.js').'?v='.substr(sha1_file(public_path('js/openstead-auth.js')), 0, 12) }}"></script>
        <div data-openstead-auth data-mode="{{ $mode }}" class="flex flex-col gap-4">
            <p role="status" data-auth-status class="text-sm" hidden></p>
            @if ($mode === 'invite')
                <x-forms.button type="button" data-invite-accept class="w-full justify-center" isHighlighted hidden>Accept invitation</x-forms.button>
                <a data-invite-sign-in class="button w-full justify-center" hidden>Sign in</a>
            @endif
            @if (in_array($mode, ['login', 'register', 'forgot', 'reset', 'mfa', 'verify', 'complete-signup', 'email-code', 'confirm-code'], true))
                <form method="post" data-auth-form class="flex flex-col gap-4">
                    @if (in_array($mode, ['login', 'register', 'forgot', 'complete-signup', 'email-code'], true))
                        <x-forms.input name="email" type="email" label="Email" aria-label="Email" autocomplete="username" required autofocus />
                    @endif
                    @if (in_array($mode, ['login', 'register', 'reset'], true))
                        <x-forms.input name="password" type="password" label="Password" aria-label="Password" :copyable="false"
                            :autocomplete="$mode === 'login' ? 'current-password' : 'new-password'" required />
                    @endif
                    @if ($mode === 'mfa')
                        <x-forms.input name="code" label="Authenticator or recovery code" aria-label="Authenticator or recovery code"
                            autocomplete="one-time-code" required />
                    @endif
                    @if ($mode === 'confirm-code')
                        <p class="text-sm">Enter the sign-in code sent to your invited email address.</p>
                        <x-forms.input name="code" label="Sign-in code" aria-label="Sign-in code"
                            autocomplete="one-time-code" required autofocus />
                    @endif
                    @if ($mode === 'login')
                        <div class="flex justify-end"><a href="/forgot-password" class="auth-text-link">Forgot password?</a></div>
                    @endif
                    @if (in_array($mode, ['register', 'complete-signup', 'forgot'], true))
                        <div data-auth-turnstile class="flex min-w-0 justify-center"></div>
                    @endif
                    <x-forms.button type="submit" class="w-full justify-center" :disabled="in_array($mode, ['register', 'complete-signup', 'forgot'], true)" isHighlighted>
                        {{ match ($mode) {
                            'register', 'complete-signup' => 'Create account',
                            'forgot' => 'Send reset link',
                            'reset' => 'Set new password',
                            'mfa' => 'Verify sign-in',
                            'verify' => 'Verify email',
                            'email-code' => 'Email me a sign-in code',
                            'confirm-code' => 'Verify sign-in code',
                            default => 'Sign in',
                        } }}
                    </x-forms.button>
                </form>
            @endif

            @if (in_array($mode, ['login', 'mfa'], true))
                <x-forms.button type="button" data-auth-passkey class="w-full justify-center" hidden>Sign in with a passkey</x-forms.button>
            @endif
            @if (in_array($mode, ['login', 'register'], true))
                <div data-auth-providers hidden>
                    <div class="auth-divider"><span>Or continue with</span></div>
                    <div class="flex flex-col gap-2">
                        @foreach (['github' => 'GitHub', 'google' => 'Google'] as $provider => $label)
                            <x-forms.button type="button" data-auth-provider="{{ $provider }}" class="w-full justify-center" hidden>
                                <img class="size-5 shrink-0 {{ $provider === 'github' ? 'dark:invert' : '' }}"
                                    src="{{ asset('svgs/'.$provider.'.svg') }}" alt="">
                                Continue with {{ $label }}
                            </x-forms.button>
                        @endforeach
                    </div>
                </div>
            @endif
        </div>
        <x-slot:footer>
            @if ($mode === 'email-code')
                <span>Openstead V3 is invite-only.</span>
            @elseif ($mode === 'login')
                <span>New to Openstead?</span>
                <a href="/register" class="auth-text-link">Create an account</a>
            @elseif ($mode !== 'invite')
                <a href="/login" class="auth-text-link">Back to sign in</a>
            @endif
        </x-slot:footer>
    </x-auth.shell>
</x-layout-simple>
