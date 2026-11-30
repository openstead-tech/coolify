<?php

namespace App\Http\Middleware;

use App\Support\OpensteadSession;
use Illuminate\Auth\Middleware\Authenticate as Middleware;
use Illuminate\Http\Request;

class Authenticate extends Middleware
{
    protected function authenticate($request, array $guards)
    {
        if ($guards === [] || in_array('web', $guards, true)) {
            OpensteadSession::authenticate($request);
        }

        parent::authenticate($request, $guards);
    }

    protected function redirectTo(Request $request): ?string
    {
        if ($request->expectsJson()) {
            return null;
        }
        $parameters = OpensteadSession::enabled() && $request->isMethod('GET')
            ? ['next' => $request->getRequestUri()]
            : [];

        return route('login', $parameters);
    }
}
