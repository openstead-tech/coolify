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

### Signup abuse protection

The V3 Django API blocks recognized temporary and bot mailboxes when creating accounts. Existing account sign-in and email recovery use the saved account address.

Create a hostname-scoped Managed Turnstile widget for the V3 dashboard. On the V3 Django API set `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, and `TURNSTILE_REQUIRED=true`. Keep the secret on Django and match `FRONTEND_URL` to the widget hostname. Deploy the updated frontend and API before enabling the flag. The challenge covers password signup, first-time GitHub and Google signup, and password reset requests. Existing linked GitHub, Google, and passkey sign-in use their normal flows. The browser needs access to `https://challenges.cloudflare.com` for the script and iframe.

### Invited preview

Use a separate preview hostname. Before publishing it, configure a Cloudflare Access self-hosted application for the entire hostname with one Allow policy whose Emails selector contains only the invited addresses. Use a private origin through Cloudflare Tunnel with Access token validation enabled. Keep the preview Django API private behind the same gateway.

On the preview shell set `OPENSTEAD_PREVIEW_ONLY=true` and `OPENSTEAD_PREVIEW_EMAILS` to the comma-separated Openstead account addresses invited to use the interface. The shell checks the verified email returned by Django before creating or loading a shell account. An empty list denies every account. An invited tester signs in at Cloudflare first, then uses their allowed Openstead account. The shell setting gates the interface, and Cloudflare Access gates the full preview hostname, including the API proxy.

## Managed placement in V3

Registration lands on the dashboard. Create a project from Projects or the dashboard, then use New Resource in its environment. The catalog leads to configuration for the selected application, database, or worker. Creating a resource saves its configuration. Deploy starts the saved resource through the existing Openstead queue. Region defaults to automatic placement on Openstead Managed.

The customer gateway only serves the managed dashboard, its assets, and approved Openstead API routes. Shell updates require an Openstead session and may call the explicitly allowed Livewire actions. Use a separate private operator surface for fleet administration. The customer gateway and runtime overlay must ship together.

For a connected preview, route the same-origin `/openstead-api/api/…` prefix to the Openstead API with `/openstead-api` stripped. The managed creation flow calls `/api/bootstrap`, `/api/auth/browser/v1/auth/login`, `/api/v1/console`, `/api/v1/catalog`, and the workspace project and service collections. Configure the preview origin in Django's trusted CSRF origins and use distinct session and CSRF cookie names for the preview. Deployment availability comes from the Openstead catalog. The gateway must forward workspace service detail (`/services/<service>`), deployment creation and status (`/services/<service>/deploys` and `/services/<service>/deploys/<deployment>`), and deployment logs (`/services/<service>/logs`). Openstead queues deployments through its existing worker. The dashboard tracks the selected deployment and shows its application URL after the release is live. Saving a draft never allocates a server.

### Managed dashboard API routes

Include `runtime/nginx/openstead-api.conf` in the TLS-terminating customer server block. Define `openstead_api` for private Django and `openstead_shell` for the private Laravel shell. The include owns `location /` and must be the only set of customer-facing routes. Django enforces identity, workspace membership, protected-environment permissions, and plan entitlements.

The workspace sidebar opens Openstead's existing project, activity, usage, analytics, integrations, templates, blueprints, storage, team, shared variables, notification, and account endpoints. Resource settings and logs use the existing service IDs. The legacy service Compute link opens Usage, and resource creation uses the backend's included defaults.

The preview displays historical measurements, jobs, and logs from its API database. Live deployments, terminal sessions, database management, and provider actions require the existing Openstead worker, runtime fleet, and provider configuration. Browser ZIP uploads also require the backend's existing private source storage.

### Managed billing

Team → Billing uses the Openstead backend’s Hobby and Pro plans, effective usage limits, Stripe Checkout and Customer Portal. The gateway forwards the Stripe webhook and redirects the existing `/dashboard/billing` return URL into the managed workspace. Set `FRONTEND_URL` to the V3 dashboard origin and configure the Stripe key, Pro Price ID and webhook signing secret on the API. Use matching test credentials and `STRIPE_LIVE_MODE=false` for previews.

[PipeOps pricing](https://pipeops.io/pricing) is the V3 reference for explaining base plan allowances, managed usage, and cost estimates. Stripe and the Openstead backend remain the source for the current plan and prices.

### GitHub App imports

The deployment forms use Openstead’s existing GitHub App configuration through the Openstead API. Workspace owners and admins connect GitHub and select repository access on GitHub. Developers can import from the workspace’s active installations. Keep the GitHub App credentials on the Openstead backend. The preview gateway also forwards the workspace GitHub collection, `connect`, `install`, `repositories`, and `branches` under `/openstead-api/api/v1/workspaces/<workspace>/github`. The existing GitHub App OAuth and setup URLs must reach `/api/v1/github/oauth/callback` and `/api/v1/github/install/callback` on the configured Openstead frontend origin.

### V3 release check

Run the gateway check after deploying the shell and gateway together. Loopback HTTP is accepted for this check.

```sh
V3_ORIGIN=http://localhost:18000 node scripts/check-v3-release.mjs --gateway-only
```

For the full check, use the HTTPS Render pilot or a `v3-staging.` dashboard with a staging database, registry, worker, and deployment host. Prepare a disposable workspace named `V3 staging release check` and a repository-backed web service named `v3-release-check-<suffix>` with automatic deployments off. Both immutable commits must be reachable from the configured branch. Keep the first commit serving a unique text marker at `/`. Make the second build successfully and exit nonzero at runtime. Attach an HTTPS custom hostname starting with `v3-release-check.`.

Set `V3_ORIGIN`, `V3_WORKSPACE_ID`, `V3_SERVICE_ID`, `V3_GOOD_SHA`, `V3_BROKEN_SHA`, `V3_CUSTOM_HOST` and `V3_BODY_MARKER` in the release job. Supply `V3_STAGING_TOKEN`, a short-lived workspace write token, through a secret. Run `node scripts/check-v3-release.mjs`.

The full check deploys both commits through the V3 gateway, polls the two public HTTPS addresses during the failed release, and verifies the previous release remains active. A failed check blocks promotion. Run it serially against a dedicated service. The script retains release records for diagnosis.

### Render pilot

Build the shell from `runtime/render/Dockerfile` using the repository root as the build context. Run it as a Render web service on port 10000 with `/healthz` and private PostgreSQL and Redis. Set distinct app and session credentials. Use the private Django service address as `OPENSTEAD_RENDER_API` in `host:port` form and as `OPENSTEAD_AUTH_API` with the `http://` prefix. Set `APP_URL` and `OPENSTEAD_PUBLIC_ORIGIN` to `https://v3.dashboard.openstead.tech` and configure the invitation settings above.

The private pilot Django service uses an isolated database containing the invited test account and its required authentication records. Set its `FRONTEND_URL` to the preview URL, `MFA_PASSKEY_RP_ID=dashboard.openstead.tech`, and both invitation settings. This prevents signup and restricts API access to the verified invited account. Register the preview hostname's exact Google and GitHub callback URLs. Keep production database, deployment and billing credentials out of the pilot, and attach the preview custom domain to the web service.

To make the Render link usable while DNS is pending, set `OPENSTEAD_PREVIEW_FALLBACK_HOST=openstead-v3-web.onrender.com` on the dashboard and `OPENSTEAD_PREVIEW_RENDER_ORIGIN=https://openstead-v3-web.onrender.com` on Django. The Render hostname uses email sign-in codes for invited accounts, with the same server-side dashboard and API checks. The custom hostname remains the origin for OAuth and existing passkeys.
