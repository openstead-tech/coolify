# Coolify dashboard frontend

This branch contains the dashboard frontend source from Coolify 4.7.9 (`fb4bf6a3671e423e02e93591cd339b80f008d4f3`). The original Blade templates, JavaScript and Svelte components, styles, fonts, translations, and public assets are preserved. The project retains Coolify's Apache 2.0 license.

Use Node.js 24 to build the browser assets.

```sh
npm ci
npm run build
```

The asset build writes `public/build`. Coolify's Blade pages require server-rendered data, Blade helpers, and Livewire actions. The dashboard source here does not include the Coolify Laravel application or connect to Openstead yet.

## Managed placement in V3

Onboarding leads with GitHub import and links to the deployment catalog and Servers. Managed deployment forms review the source, destination, region, and available pricing before submission. Customer-owned server setup uses Servers, and resource creation on a connected server uses the project’s native deployment flow. The existing Openstead API supplies the workspace, project, environment, and location choices. Openstead places managed resources through its own hosting backend. The original Coolify SSH and cloud-provider setup screens use the Coolify runtime.

For a connected preview, route the same-origin `/openstead-api/api/…` prefix to the Openstead API with `/openstead-api` stripped. The managed onboarding calls `/api/bootstrap`, `/api/auth/browser/v1/auth/login`, `/api/v1/console`, `/api/v1/catalog`, and the workspace project, service, and read-only billing collections. Configure the preview origin in Django's trusted CSRF origins and use distinct session and CSRF cookie names for the preview. Deployment availability comes from the Openstead catalog. The gateway must forward workspace service detail (`/services/<service>`), deployment creation and status (`/services/<service>/deploys` and `/services/<service>/deploys/<deployment>`), and deployment logs (`/services/<service>/logs`). Openstead queues deployments through its existing worker. The dashboard tracks the selected deployment and shows its application URL after the release is live. Saving a draft never allocates a server.

[PipeOps pricing](https://pipeops.io/pricing) is the V3 reference for explaining base plan allowances, managed usage, and cost estimates alongside the bring-your-own-server option. Stripe and the Openstead backend remain the source for the current plan and prices.

### GitHub App imports

The deployment forms use Openstead’s existing GitHub App configuration through the Openstead API. Workspace owners and admins connect GitHub and select repository access on GitHub. Developers can import from the workspace’s active installations. Keep the GitHub App credentials on the Openstead backend. The preview gateway also forwards the workspace GitHub collection, `connect`, `install`, `repositories`, and `branches` under `/openstead-api/api/v1/workspaces/<workspace>/github`. The existing GitHub App OAuth and setup URLs must reach `/api/v1/github/oauth/callback` and `/api/v1/github/install/callback` on the configured Openstead frontend origin.
