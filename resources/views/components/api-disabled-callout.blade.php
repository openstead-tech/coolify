@props(['message' => 'This feature uses the Coolify API.'])

@unless (instanceSettings()->is_api_enabled)
    <x-callout type="warning" title="API access is turned off" {{ $attributes }}>
        {{ $message }}
        Contact Openstead support for help.
    </x-callout>
@endunless
