# Deployment

The [Alchemy stack](../../stacks/recount/alchemy.run.ts) deploys the core, client API, MCP, web, notifications and landing Workers on Cloudflare. The core has no route: only service bindings reach it, and the client API forwards the requests of the apps to it. The core and MCP Workers use PlanetScale Postgres through one Hyperdrive configuration. The core runs next to the database ([placement](../../packages/deployment/src/placement.ts)). The core stores uploads in one R2 bucket for each stage. The bucket serves them on its own domain, such as `uploads.recount.dev`. The MCP Worker runs the code of the MCP `execute` tool in Dynamic Workers through a Worker Loader binding. Worker Loader needs the Workers Paid plan and is in [open beta](https://developers.cloudflare.com/changelog/post/2026-03-24-dynamic-workers-open-beta).

- Production is the `prod` stage at `recount.dev`, `app.recount.dev`, `client-api.recount.dev` and `mcp.recount.dev`. Deploy it manually with `vp run deploy:prod`. This command runs `vp run ready`, then asks you to approve the plan.
- Each pull request gets a preview stage `pr-<n>`.
- The stack rejects all other remote stages.

There is no deployment lock, so coordinate releases.

## Credentials

Local development needs no credentials. Remote deployment uses two Alchemy profiles. Set them up with `vpx alchemy profile create <name>` and `vpx alchemy profile edit --profile <name>`:

| Profile | Used by | Providers |
| --- | --- | --- |
| `recount-prod` | `deploy:prod`, `deploy:plan` | Cloudflare (OAuth), PlanetScale (OAuth) |
| `recount-preview` | `deploy:preview`, `destroy:preview`, `deploy:github` | Cloudflare (OAuth), PlanetScale (OAuth), GitHub (GitHub CLI) |

- Cloudflare OAuth needs **All Scopes**. The basic scopes do not include Email Sending, Access and Account API Token Provisioning. The account needs an active `recount.dev` zone and a Workers subdomain.
- `recount-preview` needs GitHub for two reasons. A local run on a preview that the workflow created deletes its pull request comment. `deploy:github` writes the repository secrets.
- Exported provider credentials override profiles. Do not set them.

Copy `.env.production.example` to `.env.production` for the analytics settings, the source map upload and the `CI_*` tokens. The production deploy and `package:macos` stop when `VITE_POSTHOG_KEY` or `VITE_POSTHOG_HOST` is missing or empty, so no release ships without analytics and error reports. Other deploys turn analytics off when the settings are left out of the env file; an empty value there is an error. Vite reads no env files itself: the app build gets its `VITE_` values only from the deploy program (`worker.ts`, the desktop dev command, `package:macos`). With `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID` set, a build that reports to PostHog uploads its source maps there and leaves them out of the built files. Without them, stack traces in PostHog stay minified. Previews read the committed `.env.preview`, which leaves the PostHog settings out, so they ship no PostHog key and upload nothing. Domains come from the [domain declarations](../../packages/deployment/src/domains.ts).

## Production secrets

Add these to the Cloudflare account's **Secrets Store** with **Workers** scope:

| Secret               | Value                                       |
| -------------------- | ------------------------------------------- |
| `BETTER_AUTH_SECRET` | At least 32 random bytes                    |
| `ENCRYPTION_KEY`     | Canonical base64 of exactly 32 random bytes |

Keep a recovery copy of each secret:

- Cloudflare does not show stored values again.
- A new auth secret makes all sessions invalid.
- A new encryption key makes stored integration credentials unreadable.

The [core bindings](../../apps/core/src/application-secrets.ts) read the secrets by name on each invocation. No other Worker reads a secret. Do not change the secrets that Alchemy creates for its own state store.

## Migrations

1. Generate a migration with `vp run @recount/db#db:generate`.
2. Review the SQL and commit it.

Alchemy applies migrations before it starts Hyperdrive and the core. The previous core serves requests while the migrations apply. A code rollback does not roll back SQL. While Recount is pre-release with no installed users, replace schema shapes cleanly in one migration and accept brief errors during the deploy window. Once users are onboarded, migrations must stay forward-compatible with the previous core.

The database ([declaration](../../packages/deployment/src/planetscale-database.ts): `PS_5`, `eu-central`, deletion protection) stays when the stack is removed. Before you retry a failed deployment, examine the state and the next plan. Applied steps stay applied. `vp run deploy:plan` makes a plan without a deployment, but it can initialize the Alchemy state infrastructure.

After a deployment, test browser sign-in and reload. Health checks do not prove authentication or email.

## Pull request previews

The [preview workflow](../../.github/workflows/preview.yml) does these steps:

- It deploys `pr-<n>` when the pull request opens or changes.
- It destroys `pr-<n>` when the pull request closes.
- It comments `pr-<n>-landing.recount.dev`, `pr-<n>-app.recount.dev`, `pr-<n>-api.recount.dev` and `pr-<n>-mcp.recount.dev/mcp`. The app and API are same-site, so auth cookies work.
- Each preview has its own core and MCP Worker. The core of the preview takes the MCP origin from it, so the tokens of a preview are for `pr-<n>-mcp.recount.dev/mcp` and `/mcp/readonly`. A token of one stage does not open the MCP server of another.

Alchemy cannot roll back a deploy. If one resource fails, the other resources stay deployed and the job fails. The comment waits for all resources, so a failed deploy does not post or edit it. Fix the cause and push again.

Each preview gets a logical database `pr_<n>` on the production node ([declaration](../../packages/deployment/src/preview-database.ts)). The deploy that creates the database [seeds](../../stacks/recount/preview-database/seed.ts) it with a demo Workspace that the preview viewers own. Thus reviewers sign in to weeks of Time Entries. The database role inherits `postgres`, so a preview can access production data. We accept this for now. Cloudflare Access permits only the emails in [preview access](../../packages/deployment/src/preview-access.ts) to open preview web apps. Preview client APIs and MCP servers stay public behind the Recount login.

To run a preview locally, use `vp run deploy:preview pr-24` or `vp run destroy:preview pr-24` from the branch of the pull request. Local runs and workflow runs share state.

Before the first preview, deploy production and run `vp run deploy:github` once. It needs:

1. Zero Trust enabled in the Cloudflare dashboard, with the team name `recount` (Free plan). Until then, its API refuses Access calls.
2. A PlanetScale service token `recount-github-previews` with `read_database`, `read_branch`, `connect_production_branch` and `delete_production_branch_password` on the `recount` database. Alchemy cannot create this token.
3. A Cloudflare account API token `recount-github-actions`, created in the dashboard, in `CI_CLOUDFLARE_API_TOKEN`. Presigned uploads mint their own R2 token, and Cloudflare refuses token management on a token that Alchemy mints. Give it these permissions:
   - Account: Account Settings Read, Workers Scripts Write, Hyperdrive Write, Workers R2 Storage Write, Account API Tokens Write, Secrets Store Write, Access: Apps and Policies Write.
   - Zone `recount.dev`: Zone Read, DNS Write, Workers Routes Write.

The [CI declarations](../../stacks/github/alchemy.run.ts) then write the five repository secrets that the workflow uses. To rotate the Cloudflare token, roll it in the dashboard, update `.env.production` and deploy again.

## Email

The [email declarations](../../packages/deployment/src/email.ts) set up Cloudflare Email Sending for `recount.dev` (Workers Paid plan). They limit the [notifications Worker](../../apps/notifications/src/worker.ts) to `notifications@recount.dev`. The core calls the Worker through a service binding that implements `Mailer`.

- Before you approve the plan, review the existing SPF, DKIM and DMARC records.
- Adopt existing sending domains explicitly.

Authentication waits for sign-in OTP emails. Invitation email is best-effort after the mutation commits. There are no retries, no durable queue and no delivery tracking.
