# Manual releases and PR previews

The root [Alchemy stack](../../alchemy.run.ts) deploys **https://app.recount.dev** (`recount-web`) and **https://client-api.recount.dev** (`recount-api`). Each disposable `pr-N` stage owns two native Cloudflare Worker Previews under those parents, a fresh Neon project, and Hyperdrive. Preview databases contain no production data.

GitHub Actions is disabled and workflow files are removed. Pushes and merges do not check or deploy code; closing a PR does not clean up its resources. Run checks locally, coordinate releases with other maintainers, and clean up previews manually. The release commands share a local lock across stages and sibling Git worktrees, and recheck the checked-out commit before applying. There is no cross-machine lock, remote branch-head check, or scheduled reconciliation.

## Account setup

Local development needs no provider credentials; follow [development setup](development.md). For remote deployment, connect your personal accounts (`semstassen@gmail.com`) to Alchemy's `default` profile:

```sh
vp run alchemy profile edit --profile default
```

Connect Cloudflare and Neon in the native editor; prefer Cloudflare OAuth and a Neon API key. GitHub credentials are not needed. Profiles select credentials; stages select deployed infrastructure. For a new installation, run `vp run deploy:setup` to create the ignored production secret file described below. For an existing installation on a new machine, restore its original keys from your password manager. Then run `vp run deploy`: the application stack provisions its resources using those secrets. There is no separate bootstrap stack; `deploy:setup` only creates a new installation's local secret file.

Releases and remote state access verify the configured Cloudflare account and Neon organization before provisioning. Keep credentials out of commits, command arguments, and logs. Alchemy gives exported provider credentials precedence over profiles; avoid exporting them for everyday deployment.

The account's `recount.dev` zone and registered Workers subdomain must already exist; setup does not own them. Review conflicting DNS records before attaching custom domains. [Public project settings](../../infra/config.ts) own the account ID, hostnames, zone, Workers subdomain, Neon organization ID, and analytics defaults. `phc_xxx` is an intentional PostHog placeholder, so analytics remains unconfigured. PostHog settings permit environment overrides; deployment identity is fixed to these settings. A different `NEON_ORG_ID` is rejected.

Deployment credentials need Workers Scripts Write, Secrets Store Write, Hyperdrive Write, Workers Tail Read, and Zone Read/Workers Routes Write for `recount.dev`, including access to Alchemy's state resources. Worker edit permission alone is insufficient. Review the plan against the pinned Alchemy version before reducing permissions.

## Production release

From a clean, committed checkout, run:

```sh
vp run deploy
```

The command captures HEAD, runs `vp run ready`, displays the Alchemy production plan, and asks before applying it. It stops on failed checks or a changed checkout. After deployment, it retries database health, frontend/API commit markers, and exact-origin CORS checks while routes propagate, then prints the URLs. It uses the `default` profile and sets the commit marker automatically. The lock covers checks, planning, confirmation, deployment, and verification. Do not edit the checkout while releasing. Coordinate with other maintainers: separate clones or machines do not share the lock. This manual command can release your selected commit from any branch; it does not require a GitHub merge or contact GitHub.

Alchemy planning can initialize or upgrade its shared state infrastructure and may prompt for that separately. Cancelling the application release does not undo that provider setup. For a standalone infrastructure review, use `vp run alchemy plan --stage production --profile default`. After releasing, verify browser login; HTTP checks do not prove authentication or email delivery. If deployment or verification fails, inspect the reported state before retrying. Applied database migrations are not automatically rolled back.

The [database declarations](../../infra/database.ts) create `recount-production` in EU Central with PostgreSQL 18, required by `uuidv7()` migrations, and six-hour recovery history compatible with the free plan. They do not import the previous `mason` project or copy a development database. Review plans before deploying to an existing state stage.

Migration generation is manual: change the schema, run `vp run @recount/db#db:generate`, then review and commit the SQL. Alchemy applies the checked-in `packages/db/migrations` directory using `public.__drizzle_migrations__`; it never generates migrations. Order is migrations → Hyperdrive/API → web. Use forward-compatible migrations because the previous API keeps serving while migrations run. Application rollback does not roll back SQL.

Production projects and application branches are retained on stack removal; this is not a backup or protection from in-place changes. Review replacement/destructive plans and verify recovery before applying them. Failed deployments may leave tracked resources and can be retried. Backend/frontend deployment is ordered, not atomic.

**Accepted TLS limitation:** Alchemy `2.0.0-beta.83` encrypts Neon migration/import connections but disables server certificate verification. The owner accepted this upstream behavior on 2026-10-13; it cannot reliably authenticate the database server. Revisit when an upstream fix is available. See the [pinned migration implementation](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Neon/Migrations.ts). Local migration tests do not verify live TLS.

## Interrupted releases and lock recovery

Normal failure, cancellation, and interruption release the local lock. A forced process kill or machine crash can leave the empty `recount-release.lock` directory under `git rev-parse --path-format=absolute --git-common-dir`. A later release stops before checks or cloud operations and prints its exact path. Inspect running release/Alchemy processes and confirm the previous release has stopped before removing that directory with `rmdir`. Never remove a lock just because it is old. Inspect the Alchemy plan before retrying any interrupted deployment; completed migrations and resources remain applied. Raw Alchemy commands bypass this release lock, so use the release commands for application changes.

## Disposable previews

Deploy production parents first. Use the PR number, for example 8:

```sh
vp run preview 8
# After testing, or when the PR closes:
vp run preview:remove 8
```

Preview creation runs the same check → plan → confirm → deploy → verify sequence as production. The command creates or updates `pr-8` using the configured account subdomain; no environment variables need copying. Removal confirms before destroying that preview and its database, accepts only canonical PR stages, and works even with a dirty checkout. It cannot target production. PR status is not consulted: previews exist only when you explicitly create them and remain until explicitly removed.

Each preview has its own assets, bindings, Hyperdrive, database, and exact browser origin. Production disables stable `workers.dev` URLs while enabling native preview URLs. Keep frontend/API pairing explicit: service bindings from a native Preview target a bound Worker's production deployment, so the frontend uses its API preview's HTTP URL.

Test updates, browser login/reload, health, commit markers, and CORS. After destruction, verify both native previews, Hyperdrive, and the Neon project are gone while production survives. Each preview owns fresh auth and encryption keys, and cleanup removes their state alongside its resources. Production keys remain untouched. Retain shared state until every resource is accounted for. Check Neon project quotas before creating concurrent previews.

## Secrets and recovery

For a **new installation only**, create production keys with:

```sh
vp run deploy:setup
```

This writes random keys to the ignored root `.env.production.local` with owner-only permissions and refuses to overwrite an existing file. It does not contact providers, deploy, or rotate keys. An existing installation must use its saved original keys. Before the first deployment, back up the generated values in your password manager. Production configuration validates an auth secret of at least 32 bytes and a canonical base64 encryption key decoding to exactly 32 bytes before constructing Worker bindings.

The file contains two explicit secrets:

```dotenv
BETTER_AUTH_SECRET=<strong random secret>
ENCRYPTION_KEY=<base64 encoding of 32 random bytes>
```

Alchemy loads this file only for production and binds both values as native Worker secrets. The file must exist; there is no generation fallback. Production file values take precedence over the process environment, including development values loaded by Bun. Keep the file private (`chmod 600 .env.production.local`) and save both values in your password manager for recovery and deployment from another machine. Never commit the file or paste its contents into logs. For a new installation, create a random auth secret of at least 32 bytes and a random 32-byte encryption key; choose neither by hand.

Existing production keys must be preserved across releases. Changing the auth secret can invalidate sessions; changing the encryption key without re-encrypting data makes stored integration credentials unreadable. Rotation requires a reviewed change. Cloudflare's management API cannot return Worker secret values.

One `Recount` stack owns each stage's database and Workers. Disposable previews still generate their own Alchemy Random keys, which are deleted during cleanup. Local development keeps its existing dotenv values. Keys are never exported as stack outputs. Preserve encrypted remote state and recovery access; retention is not a backup.

Alchemy's shared state Worker and its account-level Secrets Store credentials remain provider-managed infrastructure. Application deployments do not own or delete that singleton store. Application keys no longer require Secrets Store reads or cross-stack references.

## Workflow checklist

| Task | Command | Prerequisite |
| --- | --- | --- |
| New installation keys | `vp run deploy:setup` | No existing installation; back up keys afterward |
| Connect deployment credentials | `vp run alchemy profile edit --profile default` | Access to the configured Cloudflare account and Neon organization |
| Production release | `vp run deploy` | Clean committed checkout and original production keys |
| Create/update PR preview | `vp run preview 8` | Production parent Workers already deployed |
| Remove PR preview | `vp run preview:remove 8` | Verify the selected PR is no longer needed |

Close the preview lifecycle explicitly: the person creating a preview removes it when its PR closes. Record preview ownership in the PR description or team coordination channel; the command does not post to GitHub. See [pinned Alchemy research](../research/deployment-alchemy-2026-10.md) for source evidence, state/preview constraints, and what still requires live verification.

## Future automation

Actions remains disabled. The unused CI stack, deployment keys, GitHub secrets/environments/variables, and local bootstrap profile have been retired. Everyday deployment uses `default`. If restoring automation, use a runner to invoke the same release flow after deliberately adding noninteractive approval and concurrency handling. Git history contains the former workflows and provisioning declarations.

## Known application limits

`Mailer.layerDev` logs sensitive OTPs and invitation payloads instead of sending email; invitation links point to localhost. Verification, password-reset OTPs, and invitations are not ready for public onboarding. Configure real delivery before inviting users.

Desktop packaging, signing/notarization, and native sidecar releases remain separate work. The [Screenpipe licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint) is unchanged.
