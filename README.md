# Coolify dashboard frontend

This branch contains the dashboard frontend source from Coolify 4.7.9 (`fb4bf6a3671e423e02e93591cd339b80f008d4f3`). The V3 dashboard adapts its Blade templates and browser assets for Openstead Managed. The project retains Coolify's Apache 2.0 license.

Use Node.js 24 to build the browser assets.

```sh
npm ci
npm run build
```

The asset build writes `public/build`. Coolify's Blade pages require server-rendered data, Blade helpers, and Livewire actions. The frontend uses the Coolify Laravel shell and calls the separate Openstead API for managed hosting.

## Coolify runtime overlay

Copy `runtime/app/` into the Coolify shell's `app/` directory at build or startup along with the frontend files. The overlay removes the automatic Coolify onboarding redirect while retaining account, team, verification, and subscription checks. It also replaces the old server onboarding component with the managed project and resource entry point. The bare `/onboarding` URL redirects to the dashboard. Explicit deployment links and GitHub callbacks still use the existing path with `step=openstead-deploy`.

## Managed placement in V3

Registration lands on the dashboard. Create a project from Projects or the dashboard, then use New Resource in its environment. The catalog leads to configuration for the selected application, database, or worker. Creating a resource saves its configuration. Deploy starts the saved resource through the existing Openstead queue. Region defaults to automatic placement on Openstead Managed.

Customer-facing V3 routes should expose Openstead Managed only. Keep the Coolify fleet, SSH, terminal, and cloud credentials routes off the customer-facing gateway, and route native resource creation links into the managed catalog. Fleet administration belongs on its operator surface. Apply equivalent restrictions to both the standard web routes and the native API. For the local Nginx gateway, add this location above the Coolify fallback:

```nginx
location ~ ^/(?:api/v1/servers|api/v1/private-keys|server|servers|terminal|destination|destinations|shared-variables/servers?|security/(?:private-key|cloud-tokens|cloud-init-scripts))(?:/|$) {
    return 404;
}
```

A customer-facing deployment must also restrict native Livewire actions and keep the Coolify engine and its operator credentials on a private network.

For a connected preview, route the same-origin `/openstead-api/api/…` prefix to the Openstead API with `/openstead-api` stripped. The managed onboarding calls `/api/bootstrap`, `/api/auth/browser/v1/auth/login`, `/api/v1/console`, `/api/v1/catalog`, and the workspace project, service, and read-only billing collections. Configure the preview origin in Django's trusted CSRF origins and use distinct session and CSRF cookie names for the preview. Deployment availability comes from the Openstead catalog. The gateway must forward workspace service detail (`/services/<service>`), deployment creation and status (`/services/<service>/deploys` and `/services/<service>/deploys/<deployment>`), and deployment logs (`/services/<service>/logs`). Openstead queues deployments through its existing worker. The dashboard tracks the selected deployment and shows its application URL after the release is live. Saving a draft never allocates a server.

### Service console API routes

The service console opens both new and existing Openstead service records. The V3 gateway also forwards these workspace-scoped paths under `/openstead-api/api/v1/workspaces/<workspace>`. Django remains responsible for authentication, workspace membership, protected-environment permissions, and entitlement checks.

| Route relative to workspace | Methods used |
| --- | --- |
| `/usage` | GET |
| `/services/<service>` | GET, PATCH |
| `/services/<service>/variables` | GET, POST |
| `/services/<service>/variables/<variable>` and its `/reveal` endpoint | PATCH, DELETE, and POST to reveal |
| `/services/<service>/analytics` | GET, PATCH |
| `/services/<service>/{logs,metrics,compute-options,runs}` | GET |
| `/services/<service>/deploys` and `/deploys/<deployment>` under the same service | GET, POST on the collection |
| `/services/<service>/domains` and `/domains/<domain>/verify` under the same service | GET, POST on the collection, POST to verify |
| `/services/<service>/connections` and `/connections/reveal` under the same service | GET, POST to reveal |
| `/services/<service>/backups` | GET, POST |
| `/services/<service>/actions` and `/operations/<operation>` under the same service | POST and GET, respectively |

Forward the public analytics script and event endpoints at `/api/traffic/script.js` and `/api/traffic/event` to Django as well so sites can use the collection settings shown in the console. Keep the returned analytics script URL reachable from the site. The preview displays historical measurements and logs from its API database even when no worker is available. Live deployment and infrastructure actions still require the Openstead worker and a registered runtime host.

[PipeOps pricing](https://pipeops.io/pricing) is the V3 reference for explaining base plan allowances, managed usage, and cost estimates. Stripe and the Openstead backend remain the source for the current plan and prices.

### GitHub App imports

The deployment forms use Openstead’s existing GitHub App configuration through the Openstead API. Workspace owners and admins connect GitHub and select repository access on GitHub. Developers can import from the workspace’s active installations. Keep the GitHub App credentials on the Openstead backend. The preview gateway also forwards the workspace GitHub collection, `connect`, `install`, `repositories`, and `branches` under `/openstead-api/api/v1/workspaces/<workspace>/github`. The existing GitHub App OAuth and setup URLs must reach `/api/v1/github/oauth/callback` and `/api/v1/github/install/callback` on the configured Openstead frontend origin.
