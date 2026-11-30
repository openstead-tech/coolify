<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class OpensteadSession
{
    public static function enabled(): bool
    {
        return filled(config('openstead.auth_api'));
    }

    public static function authenticate(Request $request): void
    {
        abort_if(config('openstead.preview_only') && ! self::enabled(), 503, 'Openstead sign-in is unavailable.');
        if (! self::enabled() || ! $request->hasSession() || $request->attributes->get('openstead.checked')) {
            return;
        }
        $request->attributes->set('openstead.checked', true);

        // The Laravel guard is request-scoped. Django alone owns the customer session.
        $guard = Auth::guard('web');
        $guard->forgetUser();
        $request->session()->forget($guard->getName());
        $request->cookies->remove($guard->getRecallerName());
        $cookieName = config('openstead.auth_cookie');
        if (! preg_match('/(?:^|;\s*)'.preg_quote($cookieName, '/').'=([A-Za-z0-9_:-]+)(?:;|$)/', $request->headers->get('Cookie', ''), $match)) {
            return;
        }
        $origin = parse_url(config('openstead.public_origin', ''));
        if (! isset($origin['host'], $origin['scheme'])) {
            abort(503, 'Openstead sign-in is unavailable.');
        }
        $host = $origin['host'].(isset($origin['port']) ? ':'.$origin['port'] : '');
        try {
            $response = Http::acceptJson()->withHeaders([
                'Cookie' => $cookieName.'='.$match[1],
                'Host' => $host,
                'X-Forwarded-Proto' => $origin['scheme'],
            ])->withoutRedirecting()->connectTimeout(2)->timeout(4)
                ->get(rtrim(config('openstead.auth_api'), '/').'/api/me');
        } catch (ConnectionException) {
            abort(503, 'Openstead sign-in is unavailable.');
        }
        if (in_array($response->status(), [401, 403], true)) {
            return;
        }
        if (! $response->ok() || ! Str::isUuid($response->json('id'))) {
            abort(503, 'Openstead sign-in is unavailable.');
        }

        $accountEmail = $response->json('email');
        if (config('openstead.preview_only')) {
            abort_unless(
                is_string($accountEmail) && in_array(strtolower($accountEmail), config('openstead.preview_emails', []), true),
                403,
                'This Openstead account has not been invited to the V3 preview.'
            );
        }

        // Reserved aliases cannot collide with native accounts by matching a customer email.
        $email = 'openstead-'.$response->json('id').'@accounts.invalid';
        $user = User::where('email', $email)->first() ?? User::firstOrCreate(['email' => $email], [
            'name' => Str::limit($response->json('name') ?: 'Openstead', 100, ''),
            'password' => Hash::make(Str::random(64)),
        ]);
        abort_if($user->id === 0 || $user->isInstanceAdmin(), 403);
        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }
        $guard->setUser($user);
        $request->attributes->set('openstead.identity', [
            'email' => $accountEmail,
            'name' => $response->json('name'),
        ]);
    }
}
