<?php

return [
    'auth_api' => env('OPENSTEAD_AUTH_API'),
    'auth_cookie' => env('OPENSTEAD_AUTH_COOKIE', 'runivo_session'),
    'public_origin' => env('OPENSTEAD_PUBLIC_ORIGIN'),
    'preview_only' => env('OPENSTEAD_PREVIEW_ONLY', false),
    'preview_fallback_host' => env('OPENSTEAD_PREVIEW_FALLBACK_HOST'),
    'preview_emails' => array_values(array_filter(array_map(
        static fn (string $email): string => strtolower(trim($email)),
        explode(',', (string) env('OPENSTEAD_PREVIEW_EMAILS', ''))
    ))),
];
