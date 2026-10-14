# Manual production deployment

The [Alchemy stack](../../alchemy.run.ts) owns the API at **https://client-api.recount.dev** (`recount-client-api`), web at **https://app.recount.dev** (`recount-web`), retained Neon project and application branch, and Hyperdrive. It supports local development and the remote `production` stage. Preview deployments are deferred until a future CI/CD setup.

GitHub Actions is disabled. Releases are manual; coordinate with other maintainers so deployments do not overlap. There is no local or cross-machine deployment lock.

## Deployment credentials

Local development needs no cloud credentials; follow [development setup](development.md). For remote deployment, connect Cloudflare and Neon in Alchemy's native profile editor:

```sh
cp .env.production.example .env.production
vpx alchemy profile edit --profile default
```

Use Cloudflare OAuth and an organization-wide Neon API key. Profiles select credentials; stages select infrastructure. The Cloudflare account selected in the profile owns remote state and resources. Neon infers the organization from the stored key; no `NEON_ORG_ID` setting is needed. The organization-wide key can create the retained project on first deploy. Exported provider credentials can override profiles, so avoid exporting them for everyday deployment.

Production domains are fixed in [domain declarations](../../deployment/domains.ts). The ignored root `.env.production`, copied above from [.env.production.example](../../.env.production.example), holds the production client URL and public analytics settings. Analytics stays disabled without a PostHog project key. Alchemy loads `.env.production`; shell values override it. The selected account must have an active `recount.dev` zone and Workers subdomain. Review conflicting DNS before attaching custom domains.

Credentials must cover Workers, Hyperdrive, custom domains, and Alchemy's shared state Worker, Durable Objects, and Secrets Store. Worker edit permission alone is insufficient; review the pinned provider's plan before reducing permissions.

## Production secrets

In the new Recount account, open **Secrets Store**, create its account store if needed, and add these secrets with the **Workers** scope:

| Secret name          | Value                                                |
| -------------------- | ---------------------------------------------------- |
| `BETTER_AUTH_SECRET` | A strong random secret containing at least 32 bytes  |
| `ENCRYPTION_KEY`     | Canonical base64 encoding of exactly 32 random bytes |

Generate new installation keys with your password manager and save an independent recovery copy. If retaining existing database data, use its original keys without rotation. Changing the auth secret can invalidate sessions; replacing the encryption key makes existing integration credentials unreadable without re-encryption. Cloudflare does not reveal stored plaintext through its dashboard or management API. [Cloudflare Secrets Store](https://developers.cloudflare.com/secrets-store/manage-secrets/).

Production declares native Secrets Store bindings by name and reads them inside each invocation through Cloudflare's asynchronous binding API. Existing authentication/encryption consumers validate the resulting configuration. No production secret-value dotenv file, secret-copy task, or secret sync is needed. Secrets are account resources managed outside the application stack, so stack removal does not delete them. Local development reads `.env.development` without Cloudflare access.

The [Alchemy Secrets Store guide](https://alchemy.run/cloudflare/security/secrets-store/) demonstrates managed `Secret`/`ReadSecret` resources. Recount reuses its native store discovery but references dashboard-managed keys by name, keeping their values and deletion lifecycle outside application state.

Provider credentials belong in Alchemy profiles, not these runtime secrets. Alchemy creates its own state-store secrets; do not create, rename, or replace them yourself.

## New Cloudflare account setup

Connect the native Alchemy profile to the new account, activate its Workers subdomain, and ensure the `recount.dev` zone is active there before attaching application domains. Alchemy discovers the Workers subdomain and reuses the account Secrets Store automatically; neither needs a setting in `.env.production`. The fixed domains are `app.recount.dev` and `client-api.recount.dev`; optional analytics values can be configured separately. Identifiers and domains are configuration, not secrets; there is no source-code account allowlist or custom bootstrap script.

Keep `CLOUDFLARE_ACCOUNT_ID`/`CLOUDFLARE_API_TOKEN` unset for normal manual deployment so the profile selects the account. For future GitHub automation, public settings can be environment variables and provider credentials can be GitHub secrets or supported OIDC authentication. GitHub configuration is not read by today's manual tasks.

A new Cloudflare account has independent Alchemy remote state. Switching account configuration does not transfer or remove old Workers, DNS, Hyperdrive, or state. Neon remains outside Cloudflare: inspect the first plan for the existing `recount-production` project/branch and migrations before approving; do not assume new Cloudflare state imports their ownership. Existing data must retain its encryption key. Any data/ownership migration or old-account cleanup is a separate operation.

## Release commands

Check and deploy production:

```sh
vp run deploy:prod
```

`deploy:prod` runs `vp run deploy:check` (documentation links, AST lint, and formatting/lint/types) followed by `vpx alchemy deploy --stage production --profile default`. Alchemy builds the API and web as part of deployment. Deployment does not run tests or desktop builds; use `vp run ready` when full verification is wanted. Both deployment tasks select the production stage explicitly. Alchemy computes the plan, asks for approval when changes exist, and applies the same plan. The task uses the `default` profile. Release reviewed, committed code and leave the checkout unchanged during deployment; there is no custom Git cleanliness or commit-recheck machinery. Calling Alchemy directly skips the task's checks.

The stack rejects every remote stage except `production` and prevents local development from using production state before selecting the state store. Production disables stable `workers.dev` and preview URLs. Keep the existing production stage name: `prod` would select a different state identity and is rejected.

For a standalone native plan:

```sh
vp run deploy:plan
```

Alchemy planning can initialize or upgrade shared state infrastructure and may prompt separately. Declining application deployment does not undo that provider setup. Use `--yes` only when intentionally bypassing native confirmation.

After deployment, test browser login and reload; HTTP health checks do not prove authentication or email delivery.

## Migrations and recovery

[Neon declarations](../../deployment/neon-database.ts) create and retain `recount-production` in EU Central with PostgreSQL 18 and six-hour recovery history. The application uses its retained `database-application-branch`, forked from `main`; migrations run only on that application branch. Project and branch resource IDs and the parent selection remain stable to preserve existing deployment state. Migration generation remains manual: update the schema, run `vp run @recount/db#db:generate`, then review and commit SQL. Alchemy applies the checked-in migrations using `public.__drizzle_migrations__` in this order: migrations → Hyperdrive/API → web.

If existing Alchemy state recorded an explicit Neon `orgId`, removing it can cause the pinned provider to plan project replacement. Inspect the next plan before approving; this configuration change does not migrate existing project ownership.

Use forward-compatible migrations because the previous API serves while they apply. Deployment is ordered, not atomic; rollback of application code does not roll back SQL. Production projects and application branches are retained on stack removal, which does not protect against in-place destructive changes. Inspect state and the next plan before retrying a failed or interrupted deployment; applied migrations and resources remain applied.

**Accepted TLS limitation:** pinned Alchemy `2.0.0-beta.83` encrypts Neon migration/import connections but disables certificate verification. The owner accepted this upstream behavior on 2026-10-13. Revisit when an upstream fix is available. [Pinned implementation](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Neon/Migrations.ts).

See [Alchemy and Janitor research](../research/deployment-alchemy-2026-10.md) for the thin CLI pattern and integration constraints. If automation returns, preserve native Alchemy planning and use explicit checks, credentials, and deployment serialization.

## Application limits

`Mailer.layerDev` logs OTPs and invitation payloads instead of sending email; invitation links point to localhost. Configure real delivery before public onboarding. Desktop packaging, signing/notarization, and native sidecar releases remain separate work. The [Screenpipe licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint) is unchanged.
