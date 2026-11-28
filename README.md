# Coolify dashboard frontend

This branch contains the dashboard frontend source from Coolify 4.7.9 (`fb4bf6a3671e423e02e93591cd339b80f008d4f3`). The original Blade templates, JavaScript and Svelte components, styles, fonts, translations, and public assets are preserved. The project retains Coolify's Apache 2.0 license.

Use Node.js 24 to build the browser assets.

```sh
npm ci
npm run build
```

The asset build writes `public/build`. Coolify's Blade pages require server-rendered data, Blade helpers, and Livewire actions. The dashboard source here does not include the Coolify Laravel application or connect to Openstead yet.

## Managed placement in V3

Onboarding offers Openstead Managed beside the SSH option. Openstead Managed and the sidebar’s Deployments link lead to a deployment catalog with dedicated pages for applications, databases, jobs, and workers. The existing Openstead API supplies the workspace, project, environment, and location choices. Openstead places managed resources through its own hosting backend. The original Coolify SSH and cloud-provider setup screens use the Coolify runtime.

For a connected preview, route the same-origin `/openstead-api/api/…` prefix to the Openstead API with `/openstead-api` stripped. The managed onboarding calls `/api/bootstrap`, `/api/auth/browser/v1/auth/login`, `/api/v1/console`, `/api/v1/catalog`, and the workspace project and service collections. Configure the preview origin in Django's trusted CSRF origins and use distinct session and CSRF cookie names for the preview. Deployment availability comes from the Openstead catalog. A saved draft never allocates a server.

[PipeOps pricing](https://pipeops.io/pricing) is the V3 reference for explaining base plan allowances, managed usage, and cost estimates alongside the bring-your-own-server option. Stripe and the Openstead backend remain the source for the current plan and prices.
