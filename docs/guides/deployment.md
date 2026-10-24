# Deployment

The [Alchemy stack](../../alchemy.run.ts) deploys the API, web and notifications Workers on Cloudflare, backed by PlanetScale Postgres through Hyperdrive. Production is the `prod` stage at `app.recount.dev` and `client-api.recount.dev`, deployed manually with `vp run deploy:prod` (runs `vp run ready`, then asks for plan approval). Each pull request gets a preview stage `pr-<n>`. The stack rejects any other remote stage. There is no deployment lock, so coordinate releases.

## Credentials

Local development needs none. Remote deployment uses three Alchemy profiles, set up with `vpx alchemy profile create <name>` and `vpx alchemy profile edit --profile <name>`:

| Profile | Used by | Providers |
| --- | --- | --- |
| `prod` | `deploy:prod`, `deploy:plan` | Cloudflare (OAuth), PlanetScale (OAuth) |
| `default` | `deploy:preview`, `destroy:preview` | Cloudflare (OAuth), PlanetScale (OAuth), GitHub (GitHub CLI) |
| `admin` | `deploy:github` | Cloudflare (API token), GitHub (GitHub CLI) |

- Cloudflare OAuth needs **All Scopes**; the basic scopes omit Email Sending and Access. The account needs an active `recount.dev` zone and a Workers subdomain.
- `default` needs GitHub because a local run on a workflow-created preview deletes its pull request comment.
- `admin` mints the CI token, which OAuth cannot do: use an account API token with all permissions on the Recount account and zones (or the Global API Key). Treat it as a root credential.
- Exported provider credentials override profiles; leave them unset.

Copy `.env.production.example` to `.env.production` for analytics settings and the `CI_PLANETSCALE_*` values. Previews read the committed `.env.preview`, which keeps analytics off. Domains come from [domain declarations](../../packages/deployment/src/domains.ts).

## Production secrets

Add these to the Cloudflare account's **Secrets Store** with **Workers** scope:

| Secret               | Value                                       |
| -------------------- | ------------------------------------------- |
| `BETTER_AUTH_SECRET` | At least 32 random bytes                    |
| `ENCRYPTION_KEY`     | Canonical base64 of exactly 32 random bytes |

Keep a recovery copy: Cloudflare never reveals stored values, changing the auth secret invalidates sessions, and replacing the encryption key makes stored integration credentials unreadable. The [API bindings](../../apps/api/src/application-secrets.ts) read them by name per invocation. Never touch the secrets Alchemy creates for its own state store.

## Migrations

Generate with `vp run @recount/db#db:generate`, review and commit the SQL; Alchemy applies migrations before starting Hyperdrive and the API. The previous API serves while they apply and rolling back code does not roll back SQL, so migrations must be forward-compatible. The database ([declaration](../../packages/deployment/src/planetscale-database.ts): `PS_5`, `eu-central`, deletion protection) survives stack removal. Before retrying a failed deployment, inspect state and the next plan; applied steps stay applied. `vp run deploy:plan` plans without deploying, but may still initialize Alchemy's state infrastructure.

After deploying, test browser sign-in and reload; health checks do not prove authentication or email.

## Pull request previews

The [preview workflow](../../.github/workflows/preview.yml) deploys `pr-<n>` on open and update, destroys it on close, and comments `pr-<n>-app.recount.dev` and `pr-<n>-api.recount.dev` (same-site, so auth cookies work). Each preview gets a logical database `pr_<n>` on the production node ([declaration](../../packages/deployment/src/preview-database.ts)). The deploy that creates it [seeds](../../packages/deployment/src/preview-seed.ts) it with a demo Workspace owned by the preview viewers, so reviewers sign in to weeks of Time Entries. Its role inherits `postgres`, so a preview can reach production data; this is accepted for now. Cloudflare Access gates preview web apps to the emails in [preview access](../../packages/deployment/src/preview-access.ts); preview APIs stay public behind Recount's login.

Run a preview locally from the pull request's branch with `vp run deploy:preview pr-24` or `vp run destroy:preview pr-24`. Local and workflow runs share state.

Before the first preview, deploy production and run `vp run deploy:github` once. It needs:

1. Zero Trust enabled in the Cloudflare dashboard with team name `recount` (Free plan); its API refuses Access calls until then.
2. A PlanetScale service token `recount-github-previews` with `read_database`, `read_branch`, `connect_production_branch` and `delete_production_branch_password` on the `recount` database; Alchemy cannot create it.

[CI declarations](../../stacks/github.ts) then mint a scoped Cloudflare token and write the five repository secrets the workflow uses.

## Email

[Email declarations](../../packages/deployment/src/email.ts) set up Cloudflare Email Sending for `recount.dev` (Workers Paid plan) and restrict the [notifications Worker](../../apps/notifications/src/worker.ts) to `notifications@recount.dev`. The API reaches it through a service binding implementing `Mailer`. Review existing SPF, DKIM and DMARC records before approving the plan, and adopt existing sending domains explicitly. Sign-in OTP emails are awaited during authentication; invitation email is best-effort after the mutation commits. There are no retries, durable queue or delivery tracking.
