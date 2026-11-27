<?php

namespace App\Openstead;

use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ConsoleController
{
    public function __construct(private Api $api) {}

    public function login()
    {
        return response()->view('openstead.login')->header('Cache-Control', 'no-store');
    }

    public function signIn(Request $request)
    {
        $credentials = $request->validate(['email' => 'required|email|max:254', 'password' => 'required|string|max:4096']);
        $csrf = $this->api->request('GET', '/api/bootstrap');
        abort_unless($csrf->successful() && is_string($csrf->json('csrfToken')), 503);
        $result = $this->api->request('POST', '/api/auth/browser/v1/auth/login', $credentials, $this->api->responseCookies($csrf), [
            'X-CSRFToken' => $csrf->json('csrfToken'),
        ]);
        $response = $result->json('meta.is_authenticated') === true
            ? to_route('dashboard')
            : to_route('openstead.login')->with('notice', $result->json('errors.0.message') ?? 'Sign-in requires more account verification.');
        foreach ([...$this->api->responseCookies($csrf), ...$this->api->responseCookies($result)] as $cookie) {
            $response->headers->setCookie($cookie);
        }

        return $response;
    }

    public function signOut()
    {
        $result = $this->api->request('DELETE', '/api/auth/browser/v1/auth/session');
        abort_unless($result->successful() || $result->status() === 401, $result->status());
        $response = to_route('openstead.login');
        foreach ($this->api->responseCookies($result) as $cookie) {
            $response->headers->setCookie($cookie);
        }

        return $response;
    }

    public function dashboard(Request $request)
    {
        return $this->page($request, 'openstead.dashboard');
    }

    public function project(Request $request, string $project)
    {
        return $this->page($request, 'openstead.project', function (array $data) use ($project) {
            $selected = collect($data['projects'])->firstWhere('id', $project);
            abort_unless($selected, 404);

            return ['project' => $selected];
        });
    }

    public function service(Request $request, string $service, string $section = 'configuration')
    {
        return $this->page($request, 'openstead.service', function (array $data) use ($service, $section) {
            $selected = collect($data['services'])->firstWhere('id', $service);
            abort_unless($selected, 404);
            $tabs = ['configuration' => 'Configuration', 'deploys' => 'Deployments', 'logs' => 'Runtime Logs', 'metrics' => 'Metrics'];
            $database = in_array($selected['kind'], ['postgres', 'mysql', 'redis'], true);
            $tabs += $database ? ['connections' => 'Connections', 'backups' => 'Backups'] : ['variables' => 'Environment Variables'];
            if (in_array($selected['kind'], ['static', 'web'], true)) {
                $tabs['domains'] = 'Domains';
            }
            abort_unless(isset($tabs[$section]), 404);
            $result = $section === 'configuration' ? null : $this->api->request(
                'GET', "/api/v1/workspaces/{$data['selected']}/services/{$service}/{$section}",
            );

            return ['service' => $selected, 'tabs' => $tabs, 'section' => $section, 'detail' => $result?->json() ?? [], 'available' => $result?->successful() ?? true];
        });
    }

    public function newResource(Request $request, string $project)
    {
        return $this->page($request, 'openstead.new', function (array $data) use ($project) {
            $selected = collect($data['projects'])->firstWhere('id', $project);
            abort_unless($selected, 404);
            abort_if($data['workspace']['role'] === 'viewer', 403);

            return ['project' => $selected];
        });
    }

    public function createProject(Request $request)
    {
        $input = $request->validate(['workspace' => 'required|uuid', 'name' => 'required|string|max:80', 'description' => 'nullable|string|max:500']);
        $result = $this->api->request('POST', "/api/v1/workspaces/{$input['workspace']}/projects", [
            'name' => $input['name'],
            'description' => $input['description'] ?? '',
        ]);
        return $result->successful()
            ? to_route('openstead.project', ['project' => $result->json('project.id'), 'workspace' => $input['workspace']])
            : to_route('dashboard', ['workspace' => $input['workspace']])->with('notice', $result->json('errors.0.message') ?? 'Project creation failed.');
    }

    public function createResource(Request $request, string $project)
    {
        $input = $request->validate([
            'workspace' => 'required|uuid', 'environment' => 'required|uuid', 'name' => 'required|string|max:63',
            'kind' => 'required|in:web,static,private,worker,cron,postgres,mysql,redis',
            'repository' => 'nullable|url:http,https|max:500', 'branch' => 'nullable|string|max:200',
            'image' => 'nullable|string|max:450', 'port' => 'nullable|integer|between:1,65535',
            'publishDirectory' => 'nullable|string|max:255', 'schedule' => 'nullable|string|max:120',
            'archive' => 'nullable|file|extensions:zip|max:65536',
        ]);
        $database = in_array($input['kind'], ['postgres', 'mysql', 'redis'], true);
        $configuration = ['sourceType' => 'none'];
        if (! $database && filled($input['repository'] ?? null)) {
            $configuration = ['sourceType' => 'repository', 'repository' => $input['repository'], 'branch' => $input['branch'] ?? 'main'];
        } elseif (! $database && filled($input['image'] ?? null)) {
            $configuration = ['sourceType' => 'image', 'image' => $input['image'], 'buildMethod' => 'image'];
        }
        $workspace = $input['workspace'];
        $selectionToken = [];
        if (! $database && $request->hasFile('archive')) {
            $upload = $this->api->request('POST', "/api/v1/workspaces/{$workspace}/source-archives/upload", archive: $request->file('archive'));
            if (! $upload->successful()) {
                return to_route('openstead.new', ['project' => $project, 'workspace' => $workspace])
                    ->with('notice', $upload->json('errors.0.message') ?? 'Archive upload failed.');
            }
            $configuration = ['sourceType' => 'archive', 'sourceArchiveId' => $upload->json('archive.id')];
            $selectionToken = ['sourceArchiveToken' => $upload->json('archive.selectionToken')];
            if ($input['kind'] === 'static' && $upload->json('archive.analysis.runtime') === 'static') {
                $configuration += ['runtime' => 'static', 'publishDirectory' => '.'];
            }
        }
        foreach (['port', 'publishDirectory', 'schedule'] as $field) {
            if (filled($input[$field] ?? null)) {
                $configuration[$field] = $field === 'port' ? (int) $input[$field] : $input[$field];
            }
        }
        $result = $this->api->request('POST', "/api/v1/workspaces/{$input['workspace']}/services", [
            'name' => $input['name'], 'kind' => $input['kind'], 'projectId' => $project,
            'environmentId' => $input['environment'], 'configuration' => $configuration, ...$selectionToken,
        ]);

        return $result->successful()
            ? to_route('openstead.service', ['service' => $result->json('service.id'), 'workspace' => $input['workspace']])
            : to_route('openstead.new', ['project' => $project, 'workspace' => $input['workspace']])->with('notice', $result->json('errors.0.message') ?? 'Resource creation failed.');
    }

    public function credentials(Request $request, string $service)
    {
        return $this->page($request, 'openstead.credentials', function (array $data) use ($service) {
            $selected = collect($data['services'])->firstWhere('id', $service);
            abort_unless($selected && in_array($selected['kind'], ['postgres', 'mysql', 'redis'], true), 404);
            $result = $this->api->request('POST', "/api/v1/workspaces/{$data['selected']}/services/{$service}/connections/reveal");
            abort_unless($result->successful(), $result->status());

            return ['service' => $selected, 'credentials' => $result->json('credentials', [])];
        });
    }

    public function action(Request $request, string $operation)
    {
        $input = $request->validate(['workspace' => 'required|uuid', 'service' => 'required|uuid', 'name' => 'nullable|string|max:253', 'value' => 'nullable|string|max:8192', 'confirm' => 'nullable|string|max:80']);
        $base = "/api/v1/workspaces/{$input['workspace']}/services/{$input['service']}";
        [$method, $section, $payload] = match ($operation) {
            'deploy' => ['POST', 'deploys', []],
            'backup' => ['POST', 'backups', ['requestId' => (string) Str::uuid()]],
            'domain' => ['POST', 'domains', ['name' => $input['name'] ?? '']],
            'variable' => ['POST', 'variables', ['key' => $input['name'] ?? '', 'value' => $input['value'] ?? '']],
            'rename' => ['PATCH', '', ['name' => $input['name'] ?? '']],
            'delete' => ['DELETE', '', ['confirm' => $input['confirm'] ?? '']],
            default => abort(404),
        };
        $target = $section === '' ? $base : $base.'/'.$section;
        $result = $this->api->request($method, $target, $payload, headers: ['Idempotency-Key' => (string) Str::uuid()]);

        if ($operation === 'delete' && $result->successful()) {
            return to_route('dashboard', ['workspace' => $input['workspace']])->with('notice', 'Service deletion requested.');
        }

        return to_route('openstead.service', ['service' => $input['service'], 'section' => match ($operation) {
            'deploy' => 'deploys', 'backup' => 'backups', 'domain' => 'domains', 'variable' => 'variables', default => 'configuration',
        }, 'workspace' => $input['workspace']])->with('notice', $result->successful() ? 'Request accepted.' : ($result->json('errors.0.message') ?? 'Openstead could not complete the request.'));
    }

    private function page(Request $request, string $view, ?callable $details = null)
    {
        $input = $request->validate(['workspace' => 'nullable|uuid']);
        $data = $this->api->request('GET', '/api/v1/console', ['mode' => 'overview', 'strict' => '1', ...$input]);
        if ($data->status() === 401) {
            return to_route('openstead.login');
        }
        abort_unless($data->successful(), $data->status());
        $console = $data->json();
        $extra = isset($console['accessError']) ? [] : ($details ? $details($console) : []);

        return response()->view(isset($console['accessError']) ? 'openstead.dashboard' : $view, ['console' => $console, ...$extra])->header('Cache-Control', 'no-store');
    }
}
