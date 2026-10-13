# Manual releases and PR previews

The root [Alchemy stack](../../alchemy.run.ts) deploys **https://app.recount.dev** (`recount-web`) and **https://client-api.recount.dev** (`recount-api`). Each disposable `pr-N` stage owns two native Cloudflare Worker Previews under those parents, a fresh Neon project, and Hyperdrive. Preview databases contain no production data.

GitHub Actions is disabled and workflow files are removed. Pushes and merges do not check or deploy code; closing a PR does not clean up its resources. Run checks locally, coordinate releases with other maintainers, and clean up previews manually. There is no automatic deployment lock, stale-head check, or scheduled reconciliation.

## Account setup

Local development needs no provider credentials; follow [development setup](development.md). For remote deployment, connect your personal accounts (`semstassen@gmail.com`) to Alchemy's `default` profile:

```sh
vp run setup:profile --role developer
```

[Profile setup](../../infra/setup-profile.ts) connects missing Cloudflare, GitHub, and Neon providers and preserves existing connections. Choose Cloudflare OAuth or a scoped deployment token, GitHub CLI authentication, and a Neon API key. Profiles select credentials; stages select deployed infrastructure. Keep credentials out of commits, command arguments, and logs. Avoid exported provider credentials when using profiles: Alchemy gives environment credentials precedence.

Maintainers can run `vp run setup` to provision both application secrets stages, then production, using `default`. This applies infrastructure changes and stops on failure; rerunning reconciles resources and preserves generated keys. It does not provision CI credentials. On another device, connect the same accounts; shared Cloudflare state preserves infrastructure and keys.

The account's `recount.dev` zone and registered Workers subdomain must already exist; setup does not own them. Review conflicting DNS records before attaching custom domains. [Public project settings](../../infra/project-settings.ts) own the zone, Neon organization ID, and analytics configuration. `phc_xxx` is an intentional PostHog placeholder, so analytics remains unconfigured. Explicit environment settings override these defaults.

Deployment credentials need Workers Scripts Write, Secrets Store Write, Hyperdrive Write, Workers Tail Read, and Zone Read/Workers Routes Write for `recount.dev`, including access to Alchemy's state resources. Worker edit permission alone is insufficient. Review the plan against the pinned Alchemy version before reducing permissions.

## Production release

Deploy from the clean commit you intend to release:

```sh
vp run ready
DEPLOYMENT_SHA=$(git rev-parse HEAD) vp run --no-cache deploy:plan --profile default
DEPLOYMENT_SHA=$(git rev-parse HEAD) vp run --no-cache deploy --profile default
curl --fail --silent --show-error --max-time 10 https://client-api.recount.dev/health
```

Production commands select the stage explicitly and deployment remains interactive. Verify the web page, database health, and browser login. The frontend `recount-commit` meta tag and API `X-Recount-Commit` header should match the released SHA. Verify credentialed CORS permits the configured web origin and rejects unrelated origins. HTTP health checks alone do not prove authentication or email delivery.

The [database declarations](../../infra/database.ts) create `recount-production` in EU Central with PostgreSQL 18, required by `uuidv7()` migrations, and six-hour recovery history compatible with the free plan. They do not import the previous `mason` project or copy a development database. Review plans before deploying to an existing state stage.

Migration generation is manual: change the schema, run `vp run @recount/db#db:generate`, then review and commit the SQL. Alchemy applies the checked-in `packages/db/migrations` directory using `public.__drizzle_migrations__`; it never generates migrations. Order is migrations → Hyperdrive/API → web. Use forward-compatible migrations because the previous API keeps serving while migrations run. Application rollback does not roll back SQL.

Production projects and application branches are retained on stack removal; this is not a backup or protection from in-place changes. Review replacement/destructive plans and verify recovery before applying them. Failed deployments may leave tracked resources and can be retried. Backend/frontend deployment is ordered, not atomic.

**Accepted TLS limitation:** Alchemy `2.0.0-beta.83` encrypts Neon migration/import connections but disables server certificate verification. The owner accepted this upstream behavior on 2026-10-13; it cannot reliably authenticate the database server. Revisit when an upstream fix is available. See the [pinned migration implementation](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Neon/Migrations.ts). Local migration tests do not verify live TLS.

## Disposable previews

Deploy production parents first. Replace `pr-N` with the intended PR's canonical stage, for example `pr-8`, and use the account's subdomain label:

```sh
DEPLOYMENT_SHA=$(git rev-parse HEAD) CLOUDFLARE_WORKERS_SUBDOMAIN=semstassen vp run --no-cache alchemy deploy --stage pr-N --profile default
# After testing:
CLOUDFLARE_WORKERS_SUBDOMAIN=semstassen vp run --no-cache alchemy destroy --stage pr-N --profile default
```

Each preview has its own assets, bindings, Hyperdrive, database, and exact browser origin. Production disables stable `workers.dev` URLs while enabling native preview URLs. Keep frontend/API pairing explicit: service bindings from a native Preview target a bound Worker's production deployment, so the frontend uses its API preview's HTTP URL.

Test updates, browser login/reload, health, commit markers, and CORS. After destruction, verify both native previews, Hyperdrive, and the Neon project are gone while production survives. Shared preview secrets belong to a separate stack and survive cleanup. Retain shared state until every resource is accounted for. Check Neon project quotas before creating concurrent previews.

## Secrets and recovery

The [secrets stack](../../alchemy.secrets.ts), `RecountSecrets`, owns separate `production` and `preview` stages. Each generates an auth secret and encryption key once through Alchemy Random. Application stacks consume cross-stack references without owning those resources. All PRs share only the dedicated preview keys; their databases and origins remain separate. Missing references fail deployment.

To review or provision application keys separately:

```sh
vp run --no-cache secrets:plan --stage production --profile default
vp run --no-cache secrets:deploy --stage production --profile default
# Repeat for preview.
```

Secret names include their environment; all use the account's singleton Cloudflare Secrets Store, shared with Alchemy remote state. Binding requires Account Secrets Store Edit permission and the secret's `workers` scope. Remote Workers discover bindings at initialization and read values inside each event scope; local development uses dotenv configuration. See [backend ownership](../../apps/backend/README.md) for runtime wiring.

Keep encrypted remote state and recovery copies intact. Never delete/replace Random source resources or initialize an existing secrets stage from empty state. Preserve the production encryption key across releases: replacing it without re-encrypting data makes stored values unreadable. Rotation requires a reviewed change. Cloudflare's management API and GitHub secrets do not return readable recovery copies. Secrets Store remains a beta dependency; confirm [account quota and billing](https://developers.cloudflare.com/secrets-store/manage-secrets/) and verify recovery before relying on production encryption. Four application keys plus Alchemy's state keys are used, independently of PR count.

## Optional CI restoration

The retained [CI stack](../../alchemy.ci.ts) manages scoped provider credentials, GitHub environments, secrets, and public variables. It is excluded from normal setup. If restoring automation, connect `admin` with `vp run setup:profile --role maintainer`, then review `vp run --no-cache ci:plan` before `vp run --no-cache ci:provision`. These commands select `admin`; normal deployment uses `default`. Cloudflare OAuth cannot mint tokens: bootstrap needs Account API Tokens Write, which the generated deployment token excludes. Keep bootstrap access local.

The Neon organization API key must match the configured organization; project-scoped keys cannot create future preview projects. Independent application keys do not isolate provider provisioning privileges. Restore workflow files from Git history, review trusted-code execution, main-branch policy and deployment/cleanup concurrency, then re-enable Actions. CI uses process-environment credentials with `CI=true`, including state-store credential resolution; local profiles are not runner credentials. Provisioning alone does not activate workflows. See [Alchemy CI guidance](https://alchemy.run/environments/ci/).

## Known application limits

`Mailer.layerDev` logs sensitive OTPs and invitation payloads instead of sending email; invitation links point to localhost. Verification, password-reset OTPs, and invitations are not ready for public onboarding. Configure real delivery before inviting users.

Desktop packaging, signing/notarization, and native sidecar releases remain separate work. The [Screenpipe licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint) is unchanged.
