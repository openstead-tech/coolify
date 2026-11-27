<?php

namespace App\Openstead;

use Closure;
use Illuminate\Http\Request;

class ManagedRoutes
{
    public function handle(Request $request, Closure $next)
    {
        if (config('openstead.managed') && ! $request->is('openstead', 'openstead/*', '/', 'api/health', 'healthcheck', 'livewire/livewire.js', 'livewire/livewire.min.js')) {
            return response('Not found.', 404);
        }

        return $next($request);
    }
}
