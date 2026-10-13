# Manual releases and PR previews

Recount deploys **https://app.recount.dev** and **https://client-api.recount.dev** through the root [Alchemy stack](../../alchemy.run.ts). Production owns the `recount-web` and `recount-api` Workers. Same-repository PRs use `pr-<number>` stages with **native Cloudflare Worker Previews** under those parents, plus their own fresh Neon project and Hyperdrive. Both previews have their own assets, secrets, bindings, and exact browser origin. Neither Wrangler nor the cf CLI is required.

GitHub Actions is disabled for this repository while its budget is unavailable, and the workflow files are removed. Checks, production deployments, and preview cleanup are manual. A push or PR merge does not deploy anything. Existing production services continue running independently of Actions.

Run `vp run ready` before releasing, review the Alchemy plan, and deploy from the clean commit you intend to release using the commands below. Coordinate deployments with other maintainers: there is no automatic concurrency lock or stale-head check. If you create a disposable PR stage, destroy it explicitly when finished; closing a PR or deleting its branch does not clean up infrastructure.

The account's `recount.dev` zone and registered `workers.dev` subdomain must already exist. Production parents must be deployed before a PR can create previews. Existing conflicting DNS records must be reviewed before attaching Worker custom domains.

## Credentials and state bootstrap

Connect your personal accounts (`semstassen@gmail.com`) through native Alchemy profiles. For manual infrastructure setup, choose **Developer login** to connect `default`, then run setup. The optional maintainer role connects `admin` for credential provisioning if CI is restored later. These commands select the appropriate profiles for you:

```sh
vp run setup:profile
vp run setup
```

The profile command offers **Developer login** (the default choice, connecting only `default`) and **Maintainer bootstrap** (connecting `admin` and `default`). Developer onboarding needs no administrator token and continues with `vp run dev`; maintainers can run `vp run setup` to provision application infrastructure using `default`. Use `vp run setup:profile --role developer` or `--role maintainer` to skip the menu. Maintainer mode creates `admin` through Alchemy if needed. Both modes connect only missing providers and preserve existing connections; Alchemy supplies the provider authentication choices. In `admin`, connect Cloudflare with a bootstrap API token, GitHub with `gh-cli` (or a suitable personal access token), and Neon with your personal API key. In `default`, connect the same accounts with Cloudflare OAuth or a scoped deployment token, plus GitHub and Neon credentials. Use your personal Cloudflare account. In the pinned version, API-token profile connection asks for its Account ID once; OAuth discovers accounts automatically but cannot mint CI tokens. Setup reuses the saved Account ID and needs no repeated ID entry. The Cloudflare bootstrap token needs Account API Tokens Write, Workers Scripts Write, Secrets Store Write, Hyperdrive Write, Workers Tail Read, and Zone Read/Workers Routes Write for `recount.dev`; OAuth cannot mint CI tokens. Following [Alchemy's CI guidance](https://alchemy.run/environments/ci/), reserve `admin` for credential provisioning and keep `default` narrowly scoped for everyday deployment. The setup commands explicitly select these standard names, so an inherited `ALCHEMY_PROFILE` cannot redirect bootstrap. Keep bootstrap credentials local. Ordinary releases use the local `default` profile. The provisioned GitHub deployment token has no token-administration permission and is currently unused.

[Profile setup](../../infra/setup-profile.ts) uses Alchemy's native profile store and login flows; it does not copy credentials between profiles. [Setup](../../infra/setup.ts) sequences native Alchemy deployments using `default` for secrets and the application; it does not provision GitHub credentials. The optional [CI stack](../../alchemy.ci.ts) discovers the account ID from the profile, resolves the existing `recount.dev` zone by name within that account, reads the existing Workers subdomain through its native provider, manages GitHub environments/credentials/variables, and creates the scoped account-owned deployment token. It does not own or rename the account's zone or subdomain. An account with no registered subdomain must choose one in Cloudflare once; setup fails with a clear message rather than inventing a globally unique account name.

Setup then generates both secrets stages and deploys the first production application, creating the parents needed by PR previews. Each step stops on failure; rerunning reconciles the existing resources and preserves generated keys. On another device, clone the repository, install dependencies with Bun, and run `vp run setup:profile` with the appropriate role to connect the same provider accounts. Only maintainers need to rerun `vp run setup`. Shared Cloudflare state preserves the existing infrastructure and generated keys. Native profile credentials remain in Alchemy's local credential storage; no wizard, profile-creation command, or temporary environment file is required. Avoid exported provider credentials when using profiles, because Alchemy gives environment credentials precedence.

[Public project settings](../../infra/project-settings.ts) hold the zone name, optional Neon organization ID, and public analytics configuration. The PostHog key intentionally remains `phc_xxx` until the owner creates a project; deployment works, but analytics is not configured. After changing public settings, rerun setup to apply them to the application. If restoring CI, run `ci:plan` and `ci:provision` separately to synchronize GitHub configuration. The application stack uses these public defaults locally; explicit environment settings override them.

The retained CI bootstrap configuration manages GitHub environments named `production` and `preview`; they do not govern manual deployments. Application keys live in Cloudflare Secrets Store, managed separately by the [secrets stack](../../alchemy.secrets.ts) named `RecountSecrets`, with stages `production` and `preview`. Each has its own auth secret and encryption key; never reuse production values for previews. The account's singleton store is shared with Alchemy remote state, while actual secret names include their environment. Deployments consume cross-stack references without exporting application key values. Manual deployments set `DEPLOYMENT_SHA` to the commit being released and authenticate through local profiles. If CI is restored, its runner must supply `GITHUB_TOKEN`, repository identity, `DEPLOYMENT_SHA`, and provider credentials through the process environment.

For optional future CI, use your password manager for recovery copies and [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) for provisioning credentials. Cloudflare's [Secrets Store management API](https://developers.cloudflare.com/secrets-store/manage-secrets/) does not return plaintext values, so it cannot directly supply Cloudflare/Neon API credentials to the CI runner. Keep secrets out of commits, chat, command arguments, and logs. Prefer a scoped [Cloudflare account API token](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/) named `recount-github-actions`, restricted to the intended account/zone and required deployment/state permissions; verify the pinned Alchemy plan before relying on it. Binding an application secret requires [Account Secrets Store Edit](https://developers.cloudflare.com/secrets-store/access-control/) and that secret's `workers` scope. Do not grant CI permission to mint tokens. For Neon, prefer an [organization API key](https://neon.com/docs/manage/api-keys) in an organization dedicated to Recount: project-scoped keys cannot provision future PR projects. Both provisioning credentials are shared by production and trusted same-repository previews; independent application keys do not isolate their infrastructure privileges. Fork PRs receive no deployment secrets.

Rotate provider API tokens by replacing their GitHub secrets and verifying a deployment before revoking the old tokens. Preserve the production `ENCRYPTION_KEY` across releases: replacing it without re-encrypting existing data makes that data unreadable. GitHub secrets cannot serve as readable recovery copies.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | Account containing the `recount.dev` zone |
| Variable | `CLOUDFLARE_WORKERS_SUBDOMAIN` | Account subdomain label, without `.workers.dev`; required for preview origins |
| GitHub secret | `CLOUDFLARE_API_TOKEN` | Token authorized for Workers, custom domains/zone discovery, Hyperdrive, Secrets Store binding, and Alchemy state |
| GitHub secret | `NEON_API_KEY` | Neon project/branch management credential |
| Variable | `NEON_ORG_ID` | Required for projects created with an organization API key; copy from organization Settings > General information. Leave empty only for personal projects. |
| Cloudflare secret | `recount-<environment>-auth-secret` | Alchemy Random generates 48 random bytes, hex encoded; persisted once per environment |
| Cloudflare secret | `recount-<environment>-encryption-key` | Alchemy Random generates 32 random bytes, converted to canonical base64; persisted once per environment |
| Variable | `VITE_POSTHOG_KEY` | Public PostHog project key (included in browser assets) |
| Variable | `VITE_POSTHOG_HOST` | PostHog ingestion origin, e.g. `https://eu.i.posthog.com` |

Bootstrap/review Alchemy's **Cloudflare remote state** with an administrative identity before reducing the deployment token's permissions. The pinned provider uses a state Worker, SQLite Durable Object, and Secrets Store. Application-Worker edit permission alone is insufficient; verify the exact token scopes against Alchemy `2.0.0-beta.83` and the intended account. Bootstrap or upgrade the state store interactively with `vp run --no-cache deploy:plan`. Local filesystem state is used only for local development. CI sets `CI=true`, so Alchemy resolves state-store credentials from Secrets Store on every runner rather than relying on a local profile credential file. Keep deployment permissions sufficient for that resolution as well as native previews. Configure production environment branch restrictions for `main`; omit required reviewers if releases must remain automatic.

A first production deploy creates its own `recount-production` Neon project in EU Central; it does not copy a development database. The previous `mason` project is not imported. Do not deploy this new declaration to an old state stage without reviewing the plan.

## Application secrets setup and rotation

CI provisioning is optional and excluded from `vp run setup`. If restoring automation, provision CI with `vp run --no-cache ci:plan` and `vp run --no-cache ci:provision` using `admin`, selected automatically by these scripts. Restore the workflow files from Git history and re-enable Actions separately; provisioning credentials alone does not activate workflows. Cloudflare bootstrap access needs Account API Tokens Write in addition to deployment/state permissions; this permission is excluded from the generated CI token. Alchemy supports organization Neon API keys, but the pinned provider cannot create personal keys: personal setup uploads the manually created personal key. The bootstrap Cloudflare token stays local.

Provision both secrets stages before the application stack. Use the connected operator profile to review and apply:

```sh
vp run secrets:plan --stage production
vp run secrets:deploy --stage production
# Repeat with --stage preview.
```

These commands run only `alchemy.secrets.ts`; they do not create application Workers or databases. Alchemy Random resources generate each value once and reuse their encrypted state on reruns; no application keys need human input. Keep the secrets stack's encrypted remote state and recovery copies intact. Do not delete or replace the random source resources or reinitialize an existing secrets stage from empty state: changing the production encryption key makes stored data unreadable. Rotation requires an explicit reviewed change; it is never part of ordinary releases or PR cleanup.

Remote API Workers discover the bindings at initialization and read their values inside each event scope before assembling authentication/encryption services. Local development continues to use its dotenv configuration. Missing secrets stack references fail deployment; there is no fallback to GitHub application secrets. All PRs share only the dedicated preview environment's keys; their databases and origins remain separate. PR cleanup owns no application secrets, so the four retained environment secrets and account store survive it. The current [account quota](https://developers.cloudflare.com/secrets-store/manage-secrets/) is 100 secrets; this setup uses four application secrets plus Alchemy's state secrets, without consuming additional secrets for every PR. Secrets Store is currently in open beta; live setup must verify provider permissions, runtime bindings, login, encryption, and cleanup.

## Resource and migration order

The [database declarations](../../infra/database.ts) retain only the production project and application branch when removed from the stack. PR projects and branches are disposable, start without production data, and are deleted along with their Hyperdrive and native previews. The application branch is created as a child of Neon's default branch. Retention is not a backup or protection from every in-place update; review replacement/destructive plans, verify Neon recovery/backups, and never assume rolling application code back rolls schema changes back.

Migration generation is always manual: change the schema, run `vp run @recount/db#db:generate`, then review and commit the resulting SQL. Alchemy receives `packages/db/migrations` directly through the selected Neon branch's `migrations` property; it only applies existing files during development/deployment and never generates them. No `Drizzle.Schema` generation resource is declared. The explicit tracking-table name preserves `public.__drizzle_migrations__` rather than converting it into a separate Alchemy table.

The branch finishes applying migrations before its outputs become available to Hyperdrive/API; the web build then depends on the API URL. Use additive, forward-compatible migrations because the previous API continues serving while migrations run. Database credentials are never exported as stack outputs. Treat remote state as sensitive infrastructure nonetheless.

**Temporary accepted TLS risk:** Alchemy `.83` encrypts Neon migration/import connections but disables server certificate verification. On 2026-10-13, the project owner explicitly accepted using this upstream behavior for now; Recount does not patch it or disable verification globally. These connections cannot reliably authenticate the database server. Revisit this exception when an upstream fix is available; the [pinned Neon migration implementation](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Neon/Migrations.ts) contains the connection settings. Local SQL tests cover the checked-in directory and existing Drizzle history, not live TLS connections.

The web build uses `vp`, supplies public browser configuration, and serves SPA fallback routes through an assets-only Worker. The production API disables its stable `workers.dev` route; native PR previews remain available on their preview URLs. Each API deployment permits credentialed browser requests only from its configured web origin. After deployment, check API `/health`, which checks database access and returns `{ "status": "ok" }`. The release helper also verifies the API commit header, the frontend commit marker, and CORS. These checks do not prove end-to-end authentication/invitation behavior.

## Email is deliberately unavailable

Deployed Workers and the local Worker runtime use `Mailer.layerDev`: email operations log OTPs and invitation payloads instead of sending email. These sensitive values appear in Worker logs; invitation links point to localhost. Email verification, password-reset OTPs, and invitations are therefore **not ready for public use**. Configure a real delivery adapter before inviting users; adding this deployment structure does not make authentication onboarding production-ready.

## Manual production deployment

Use the connected `default` profile for production credentials; keep credentials out of committed dotenv files. Run `vp run ready` and deploy from the clean commit you intend to release:

```sh
vp run --no-cache deploy:plan --profile default
DEPLOYMENT_SHA=$(git rev-parse HEAD) vp run --no-cache deploy --profile default
curl --fail --silent --show-error --max-time 10 https://client-api.recount.dev/health
```

Production commands explicitly select the stage. The manual `deploy` command remains interactive. Verify the web page and API health after deployment; the frontend commit marker and API `X-Recount-Commit` header should match the released SHA. HTTP health checks do not prove browser login or email delivery.

For a disposable preview, deploy the root stack with `vp run alchemy deploy --stage pr-<number> --profile default`, supplying `DEPLOYMENT_SHA` and `CLOUDFLARE_WORKERS_SUBDOMAIN=semstassen`. After testing, use `vp run alchemy destroy --stage pr-<number> --profile default` with the same subdomain setting. Verify both native previews, Hyperdrive, and the Neon project are gone. Shared application secrets belong to the separate secrets stack and survive preview cleanup. There is no scheduled reconciliation while Actions is disabled; account for every preview you create.

A failed application deployment may leave resources tracked in state and can be retried or cleaned up. Backend and frontend deployment is ordered, not an atomic transaction. Retain shared state until all its resources are accounted for.

Desktop packaging, signing/notarization, and native sidecar releases remain separate work. The existing [Screenpipe licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint) is unchanged.
