# Production deployment

Recount deploys its web app to **https://app.recount.dev** and its API to **https://client-api.recount.dev** through the root [Alchemy stack](../../alchemy.run.ts). Only the `production` stage may be deployed remotely. There is no staging, PR preview, or desktop distribution workflow yet. The domain's Cloudflare zone must already exist in the deployment account; Alchemy attaches the Worker custom domains and manages their DNS/certificates. Existing conflicting DNS records must be reviewed before the first deploy.

## Credentials and state bootstrap

Supply the following settings through the process environment. Keep deployment credentials out of repository files.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | Account containing the `recount.dev` zone |
| Secret | `CLOUDFLARE_API_TOKEN` | Token authorized for Workers, custom domains/zone discovery, Hyperdrive, and Alchemy state |
| Secret | `NEON_API_KEY` | Neon project/branch management credential |
| Secret | `BETTER_AUTH_SECRET` | Independently generated strong secret, at least 32 characters |
| Secret | `ENCRYPTION_KEY` | Canonical base64 of exactly 32 random bytes; preserve it across deploys |
| Variable | `VITE_POSTHOG_KEY` | Public PostHog project key (included in browser assets) |
| Variable | `VITE_POSTHOG_HOST` | PostHog ingestion origin, e.g. `https://eu.i.posthog.com` |

Bootstrap/review Alchemy's **Cloudflare remote state** with an administrative identity before reducing the deployment token's permissions. The pinned provider uses a state Worker, SQLite Durable Object, and Secrets Store. Application-Worker edit permission alone is insufficient; verify the exact token scopes against Alchemy `2.0.0-beta.83` and the intended account. Bootstrap or upgrade the state store interactively with `vp run --no-cache deploy:plan`. Local filesystem state is used only for local development. CI/CD is deferred; deployments are manual.

No infrastructure was provisioned by adding this setup. A first production deploy creates its own `recount-production` Neon project in EU Central; it does not copy a development database. The previous `mason` project is not imported. Do not deploy this new declaration to an old state stage without reviewing the plan.

## Resource and migration order

The [database declarations](../../infra/database.ts) retain the production project and application branch when removed from the stack. The application branch is created as a child of Neon's default branch. Retention is not a backup or protection from every in-place update; review replacement/destructive plans, verify Neon recovery/backups, and never assume rolling application code back rolls schema changes back.

Migration generation is always manual: change the schema, run `vp run @recount/db#db:generate`, then review and commit the resulting SQL. Alchemy receives `packages/db/migrations` directly through the selected Neon branch's `migrations` property; it only applies existing files during development/deployment and never generates them. No `Drizzle.Schema` generation resource is declared. The explicit tracking-table name preserves `public.__drizzle_migrations__` rather than converting it into a separate Alchemy table.

The branch finishes applying migrations before its outputs become available to Hyperdrive/API; the web build then depends on the API URL. Use additive, forward-compatible migrations because the previous API continues serving while migrations run. Database credentials are never exported as stack outputs. Treat remote state as sensitive infrastructure nonetheless.

**Temporary accepted TLS risk:** Alchemy `.83` encrypts Neon migration/import connections but disables server certificate verification. On 2026-10-13, the project owner explicitly accepted using this upstream behavior for now; Recount does not patch it or disable verification globally. These connections cannot reliably authenticate the database server. Revisit this exception when an upstream fix is available; the [pinned Neon migration implementation](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Neon/Migrations.ts) contains the connection settings. Local SQL tests cover the checked-in directory and existing Drizzle history, not live TLS connections.

The web build uses `vp`, supplies public browser configuration, and serves SPA fallback routes through an assets-only Worker. The API disables `workers.dev` and permits credentialed browser requests only from the configured app origin. After deployment, check API `/health`, which checks database access and returns `{ "status": "ok" }`. This verifies availability, not the deployed commit or end-to-end authentication/invitation behavior.

## Email is deliberately unavailable

Deployed Workers and the local Worker runtime use `Mailer.layerDev`: email operations log OTPs and invitation payloads instead of sending email. These sensitive values appear in Worker logs; invitation links point to localhost. Email verification, password-reset OTPs, and invitations are therefore **not ready for public use**. Configure a real delivery adapter before inviting users; adding this deployment structure does not make authentication onboarding production-ready.

## Local production planning

Supply production credentials through the process environment, not committed dotenv files. Run `vp run ready` and deploy from the clean commit you intend to release:

```sh
vp run --no-cache deploy:plan
vp run --no-cache deploy
curl --fail --silent --show-error --max-time 10 https://client-api.recount.dev/health
```

Production commands explicitly select the stage; the stack loads only process-environment secrets for remote execution, so local dotenv files are not loaded. `deploy` remains interactive. Run one production deployment at a time.

Desktop packaging, signing/notarization, and native sidecar releases remain separate work. The existing [Screenpipe licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint) is unchanged.
