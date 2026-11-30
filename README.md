# Coolify dashboard frontend

This branch contains the dashboard frontend source from Coolify 4.7.9 (`fb4bf6a3671e423e02e93591cd339b80f008d4f3`). The V3 dashboard adapts its Blade templates and browser assets for Openstead Managed. The project retains Coolify's Apache 2.0 license.

Use Node.js 24 to build the browser assets.

```sh
npm ci
npm run build
```

The asset build writes `public/build`. Coolify's Blade pages require server-rendered data, Blade helpers, and Livewire actions. The frontend uses the Coolify Laravel shell and calls the separate Openstead API for managed hosting.

## Coolify runtime overlay

Copy `runtime/app/` and `runtime/config/` into the Coolify shell’s `app/` and `config/` directories at build or startup along with the frontend files. The overlay removes the automatic Coolify onboarding redirect while retaining account, team, verification, and subscription checks. It also replaces the old server onboarding component with the managed project and resource entry point. The bare `/onboarding` URL redirects to the dashboard. Explicit deployment links and GitHub callbacks still use the existing path with `step=openstead-deploy`.

### Openstead sign-in

On the V3 shell, set `OPENSTEAD_AUTH_API` to the private Django API origin, `OPENSTEAD_PUBLIC_ORIGIN` to the public V3 HTTPS origin, and `OPENSTEAD_AUTH_COOKIE` to Django’s session cookie name (defaults to `runivo_session`). Keep the shell private behind the gateway. Django owns password, provider, and passkey sign-in and validates the session on the shell’s authenticated requests. V3 reuses the Openstead account records and provider links from the connected Django database.

Use an isolated V3 API and database for preview testing. Set Django’s `FRONTEND_URL`, allowed hosts, and CSRF origins for the public V3 origin. Register the exact `/accounts/github/login/callback/` and `/accounts/google/login/callback/` URLs with the respective OAuth clients. The GitHub login client and the repository installation app are separate configurations. Passkeys registered for a different relying party require enrollment on the preview host through **Account Security**. A cutover on the original dashboard hostname can retain its existing passkeys and account records.

## Managed placement in V3

Registration lands on the dashboard. Create a project from Projects or the dashboard, then use New Resource in its environment. The catalog leads to configuration for the selected application, database, or worker. Creating a resource saves its configuration. Deploy starts the saved resource through the existing Openstead queue. Region defaults to automatic placement on Openstead Managed.

Customer-facing V3 routes should expose Openstead Managed only. Keep the Coolify fleet, SSH, terminal, and cloud credentials routes off the customer-facing gateway, and route native resource creation links into the managed catalog. Fleet administration belongs on its operator surface. Apply equivalent restrictions to both the standard web routes and the native API. For the local Nginx gateway, add this location above the Coolify fallback:

```nginx
location ~ ^/(?:api/v1/servers|api/v1/private-keys|server|servers|terminal|destination|destinations|shared-variables/servers?|security/(?:private-key|cloud-tokens|cloud-init-scripts))(?:/|$) {
    return 404;
}
```

A customer-facing deployment must also restrict native Livewire actions and keep the Coolify engine and its operator credentials on a private network.

For a connected preview, route the same-origin `/openstead-api/api/…` prefix to the Openstead API with `/openstead-api` stripped. The managed creation flow calls `/api/bootstrap`, `/api/auth/browser/v1/auth/login`, `/api/v1/console`, `/api/v1/catalog`, and the workspace project and service collections. Configure the preview origin in Django's trusted CSRF origins and use distinct session and CSRF cookie names for the preview. Deployment availability comes from the Openstead catalog. The gateway must forward workspace service detail (`/services/<service>`), deployment creation and status (`/services/<service>/deploys` and `/services/<service>/deploys/<deployment>`), and deployment logs (`/services/<service>/logs`). Openstead queues deployments through its existing worker. The dashboard tracks the selected deployment and shows its application URL after the release is live. Saving a draft never allocates a server.

### Managed dashboard API routes

For Nginx, include `runtime/nginx/openstead-api.conf` in the customer-facing server block before the Coolify fallback. Define the `openstead_api` upstream using the existing private Django API. This preserves the workspace API routes, authentication, GitHub OAuth callbacks, analytics intake, and object storage paths. Django enforces identity, workspace membership, protected-environment permissions, and plan entitlements.

The workspace sidebar opens Openstead's existing project, activity, usage, analytics, integrations, templates, blueprints, storage, team, shared variables, notification, and account endpoints. Resource settings and logs use the existing service IDs. The legacy service Compute link opens Usage, and resource creation uses the backend's included defaults.

The preview displays historical measurements, jobs, and logs from its API database. Live deployments, terminal sessions, database management, and provider actions require the existing Openstead worker, runtime fleet, and provider configuration. Browser ZIP uploads also require the backend's existing private source storage.

### Managed billing

Team → Billing uses the Openstead backend’s Hobby and Pro plans, effective usage limits, Stripe Checkout and Customer Portal. The gateway forwards the Stripe webhook and redirects the existing `/dashboard/billing` return URL into the managed workspace. Set `FRONTEND_URL` to the V3 dashboard origin and configure the Stripe key, Pro Price ID and webhook signing secret on the API. Use matching test credentials and `STRIPE_LIVE_MODE=false` for previews.

[PipeOps pricing](https://pipeops.io/pricing) is the V3 reference for explaining base plan allowances, managed usage, and cost estimates. Stripe and the Openstead backend remain the source for the current plan and prices.

### GitHub App imports

The deployment forms use Openstead’s existing GitHub App configuration through the Openstead API. Workspace owners and admins connect GitHub and select repository access on GitHub. Developers can import from the workspace’s active installations. Keep the GitHub App credentials on the Openstead backend. The preview gateway also forwards the workspace GitHub collection, `connect`, `install`, `repositories`, and `branches` under `/openstead-api/api/v1/workspaces/<workspace>/github`. The existing GitHub App OAuth and setup URLs must reach `/api/v1/github/oauth/callback` and `/api/v1/github/install/callback` on the configured Openstead frontend origin.
