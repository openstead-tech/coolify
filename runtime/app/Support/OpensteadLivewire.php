<?php

namespace App\Support;

use Illuminate\Http\Request;

final class OpensteadLivewire
{
    private const ACTIONS = [
        'boarding' => [],
        'dashboard' => [],
        'dashboard.active-deployments' => ['refreshDeployments'],
        'dashboard.canvas' => [],
        'dashboard.traffic-analytics' => [],
        'deployments-indicator' => [],
        'global-search' => ['openSearchModal', 'closeSearchModal'],
        'layout-popups' => [],
        'profile.appearance' => [],
        'project' => [],
        'switch-team' => [],
    ];

    public static function authorize(Request $request): void
    {
        abort_unless(OpensteadSession::enabled() && $request->user(), 403);
        $components = $request->input('components');
        abort_unless(is_array($components) && array_is_list($components) && count($components) <= 20, 400);

        foreach ($components as $component) {
            abort_unless(is_array($component) && is_string($component['snapshot'] ?? null), 400);
            // Livewire still checks the signature and hydrates the snapshot after this gate.
            $snapshot = json_decode($component['snapshot'], true, 128);
            $name = $snapshot['memo']['name'] ?? null;
            abort_unless(is_string($name) && isset(self::ACTIONS[$name]), 403);
            abort_unless(($component['updates'] ?? null) === [] && is_array($component['calls'] ?? null), 403);

            foreach ($component['calls'] as $call) {
                abort_unless(is_array($call) && ($call['path'] ?? null) === '' && ($call['params'] ?? null) === []
                    && in_array($call['method'] ?? null, self::ACTIONS[$name], true), 403);
            }
        }
    }
}
