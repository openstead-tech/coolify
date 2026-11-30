<?php

namespace App\Http\Middleware;

use App\Providers\RouteServiceProvider;
use App\Support\OpensteadSession;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class RedirectIfAuthenticated
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string ...$guards): Response
    {
        if (OpensteadSession::enabled()) {
            if ($request->isMethod('GET') && $request->is('login', 'register', 'forgot-password', 'reset-password', 'reset-password/*', 'two-factor-challenge')) {
                return response()->view('auth.openstead');
            }

            abort(404);
        }

        $guards = empty($guards) ? [null] : $guards;

        foreach ($guards as $guard) {
            if (Auth::guard($guard)->check()) {
                return redirect(RouteServiceProvider::HOME);
            }
        }

        return $next($request);
    }
}
