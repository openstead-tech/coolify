# Openstead managed console

This branch uses Coolify's original Blade base layout, compiled CSS and icons from the pinned 4.7.9 release. Managed routes use Openstead's Django API with the customer's existing session. Openstead controls resource placement. Native Coolify server onboarding, server routes, operations APIs and Livewire mutations are blocked in managed mode.

## Local preview

Point `OPENSTEAD_API_URL` to a local Django instance reachable from Docker. On Docker Desktop, `http://host.docker.internal:18308` reaches the local port. Configure Django to trust `http://localhost:18001` for local CSRF and sign in with an account from the local Openstead database.

```sh
export APP_KEY="base64:$(openssl rand -base64 32)"
export OPENSTEAD_API_URL=http://host.docker.internal:18308
docker compose -f docker/openstead/compose.yaml up --build -d
```

Open [http://localhost:18001](http://localhost:18001). Use the same local APP_KEY across restarts if you need to keep the Laravel form session. This command runs the preview without a Coolify worker or infrastructure connection. It is for local development.

The managed console currently supports email/password sign-in, workspace and project inventory, project and resource creation, public Git or image sources, ZIP uploads, resource details, deployment history, runtime logs, metrics, database connection metadata and backups, variables, domains, and the available resource actions. Openstead policies govern which operations succeed. The preview does not enable native Coolify provisioning, private GitHub connection flows, MFA entry, or Stripe billing screens.
