# Alchemy CI/CD with native Cloudflare Worker Previews

Researched: 2026-10-13. Evidence and proposal, not implementation policy. Research did not deploy infrastructure or change account settings.

## Recommendation

Use **one Alchemy stack definition** with production and `pr-N` stages. Alchemy should own the backend, frontend, database, Hyperdrive, and their lifecycle. PR stages deploy **native Cloudflare Worker Previews under the production Workers**, rather than separate Worker scripts or Version URLs. GitHub Actions supplies PR/main triggers, checks, preview links, concurrency, and close-event cleanup. This matches the user's preference for one stack and requires neither the cf CLI nor Wrangler.

| Event | Intended behavior |
| --- | --- |
| Same-repository PR opened, reopened, or updated | Check code, prepare isolated database/migrations, deploy both native Previews, smoke-test, publish their URLs |
| Push to `main` | Check code, apply compatible production migrations, deploy the production backend/frontend, smoke-test |
| PR closed, including after merge | Destroy only the corresponding PR stage, including native Previews, Hyperdrive, and disposable Neon resources |
| First production setup | Bootstrap production Workers and durable state before previews reference their parents |

## Verified Alchemy support

The repository pins **Alchemy 2.0.0-beta.83**. Native Worker Previews shipped in **beta.78**; no upgrade is necessary for this capability. The API explicitly distinguishes native Previews from `version.parent`/Version URLs. [Release introducing Worker Previews](https://github.com/alchemy-run/alchemy/releases/tag/v2.0.0-beta.78), [Worker API](https://github.com/alchemy-run/alchemy/blob/main/packages/alchemy/src/Cloudflare/Workers/Worker.ts)

Verified the installed beta.83 source, not only current online documentation:

- `preview: { of: parentWorker, name: "pr-123" }` creates a native Preview of its parent. `of` accepts a Worker reference or literal script name; `Worker.ref(id, { stage: "prod" })` can resolve a parent in another stage. It creates no separate Worker script. [Installed API](../../node_modules/alchemy/src/Cloudflare/Workers/Worker.ts)
- The provider calls `getPreview`, `createPreview`, and `createPreviewDeployment`. It bundles the existing Effect runtime, uploads assets, and includes bindings/secrets in the same deployment request. `Redacted` env values become `secret_text`; strings become plain text. No secret CLI or post-deployment secret patch is needed. [Installed provider](../../node_modules/alchemy/src/Cloudflare/Workers/WorkerProvider.ts)
- Alchemy creates previews with `ignoreBaseConfig: true`. Declare their complete resource bindings and runtime secrets; dashboard Base settings are not the stack's configuration source. [Provider implementation](https://github.com/alchemy-run/alchemy/blob/main/packages/alchemy/src/Cloudflare/Workers/WorkerProvider.ts)
- StaticSite and Vite props inherit Worker props, including `preview`; native previews therefore support the frontend assets as well as the backend. [Installed StaticSite](../../node_modules/alchemy/src/Cloudflare/Website/StaticSite.ts), [Installed Vite](../../node_modules/alchemy/src/Cloudflare/Website/Vite.ts)
- Destroy calls native `deletePreview` and returns before the production-script deletion path. Missing preview/parent is treated as already removed. Outputs include stable URLs and preview/deployment identifiers. [Installed lifecycle](../../node_modules/alchemy/src/Cloudflare/Workers/WorkerProvider.ts)

Parent Workers must already exist. Preview resources reject script-level `name`, `namespace`, `domain`, `routes`, `workersDev`, `access`, cron, and tail-consumer settings; configure those on parents. Native previews are mutually exclusive with version configuration. [Worker preview configuration](https://github.com/alchemy-run/alchemy/blob/main/packages/alchemy/src/Cloudflare/Workers/Worker.ts)

## Isolation and ownership

Cloudflare's new native **Worker Previews** are distinct from **Version URLs**. A stable preview URL follows the latest deployment of a named preview. Version URLs identify uploaded versions and do not establish isolated external infrastructure. [Compare workflows](https://developers.cloudflare.com/workers/previews/compare-workflows/)

External resources need separate bindings. A distinct Hyperdrive configuration must point at an isolated database/schema; merely creating a Preview does not isolate Neon. Service bindings from a Preview target the bound Worker's **production** deployment. Pass the API Preview URL to the frontend and keep browser/API HTTP wiring explicit. [Resources and isolation](https://developers.cloudflare.com/workers/previews/resources/)

For the initial setup, use a disposable **Neon project per PR stage**, with an empty or synthetic-data database, checked-in migrations, and one stage-specific Hyperdrive. Reuse the project on subsequent pushes. Retain production projects/branches only; PR resources must be destroyable. This fits the repository's existing per-stage project construction and avoids introducing shared-project ownership complexity. Check project quotas/cost before enabling it. If plan limits require branches in a shared preview-only project, adopt that deliberately after verifying branch deletion and ownership with the pinned provider. Never branch from production data merely for convenience. [Neon branching](https://neon.com/docs/introduction/branching), [Installed Neon project provider](../../node_modules/alchemy/src/Neon/Project.ts), [Installed branch provider](../../node_modules/alchemy/src/Neon/Branch.ts)

Use returned URLs for auth base URL, exact trusted origins, CORS, and frontend API configuration. Preserve host-only cookies and the existing SameSite policy. Workers under the same account subdomain are not inherently cross-site: the Public Suffix List contains `workers.dev`, not `*.workers.dev`; still verify browser login and credentialed requests. Custom-domain previews are a parent setting with feature/DNS/certificate prerequisites, so keep them optional until verified. [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat), [Custom-domain previews](https://developers.cloudflare.com/workers/previews/custom-domains/)

## CI and cleanup

Use validated `pr-N` stage names derived from GitHub's PR number and the same stage throughout deploy/destroy. Permit credentialed preview execution only when the PR head repository matches this repository. Fork PRs may run credential-free checks, but must not execute privileged deployment code. Minimize workflow permissions; avoid privileged checkout of untrusted PR code. Same-repository PR code still executes with the deployment credentials, so separate preview/production secrets and account access where practical. Cloudflare tokens commonly authorize an account, not one Preview. [GitHub secure use](https://docs.github.com/en/actions/reference/security/secure-use), [Cloudflare token permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)

Keep one deployment owner. Use a per-PR concurrency group shared by deploy and close cleanup; serialize production releases separately. Ensure a delayed/retried PR deployment checks that the PR remains open before creating resources. Cleanup should be idempotent and manually retryable, using the exact stage and persistent remote state. Remove native Previews before deleting their external database/Hyperdrive dependencies; Alchemy's dependency graph should own that order. Do not let a PR stage own the referenced production parents. [Alchemy resource model](https://github.com/alchemy-run/alchemy), [Cloudflare explicit close cleanup example](https://developers.cloudflare.com/workers/previews/examples/)

Production runs release checks before mutations, then compatible SQL migrations, backend deployment, frontend deployment, and smoke checks. Protect main merges with required checks. A Worker rollback does not undo SQL migrations. Use frozen Bun installs and existing `vp` checks; run platform-specific desktop tests on a supported runner rather than assuming every test works on Linux.

Cloudflare Workers Builds remains an optional later trigger/logging host: custom commands are supported, but automatic URL comments for an Alchemy-only command are not established by the documentation. The documented integration invokes Wrangler. Do not add another deployment owner merely to obtain automatic comments; GitHub can publish Alchemy outputs directly. [Build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [Native preview CI examples](https://developers.cloudflare.com/workers/previews/examples/)

## Acceptance and unresolved live checks

1. Bootstrap parents/state and verify that a PR deploy appears as two native Previews under the existing Workers, with no extra Worker scripts.
2. Exercise two simultaneous PRs and repeat pushes: stable URLs, separate databases, successful migrations, browser login/reload, and correct frontend/API pairing.
3. Close both abandoned and merged PRs; verify their Previews, Hyperdrive, and Neon resources disappear while production survives. Test a close/deploy race and manual retry.
4. Push main and verify the deployed SHA, production auth, and smoke checks; test a failed migration/deploy without claiming an atomic two-Worker transaction.

Unverified live facts: deployment credentials, parent Worker/account settings, remote state bootstrap, Neon project quotas/cost, native/custom-domain preview access, and end-to-end CI behavior. Source inspection proves capability; only a live pilot proves the configured pipeline works. This research does not claim deployment automation is active.

## Native credential provisioning

The pinned version includes `Cloudflare.ApiToken.AccountApiToken` and `GitHub.Secret`, matching [Alchemy’s CI guide](https://alchemy.run/cloudflare/tutorial/part-5/): use local bootstrap authorization to mint an account-owned deployment token and upload its redacted value directly to GitHub. The bootstrap token needs Account API Tokens Write; the generated deployment token excludes that permission. Account-owned zone policies nest the zone resource beneath its owning account. `GitHub.Variable` handles public configuration.

The installed Neon provider supports `OrganizationApiKey`, which can generate a separate organization-wide deployment credential. It has no personal API-key provisioning resource, so personal-project setup still needs a human-created personal key. PR project creation requires project-management scope, not a project-restricted key. [Pinned Neon key resource](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Neon/OrganizationApiKey.ts).

## Profile-based setup and discovery

Native Alchemy profiles connect Cloudflare, GitHub, and Neon. The pinned Cloudflare API-token profile flow asks for Account ID once; OAuth enumerates accounts but cannot mint API tokens. Bootstrap uses the saved account ID, `Cloudflare.Zone.resolveZoneId` with the project zone name and account filter, and the native `Workers.Subdomain.Provider.list()` for read-only subdomain discovery. The account-wide subdomain is not declared as an owned resource. GitHub deployment environments are native resources too. Public analytics settings stay in project configuration; profiles are for provider authentication. [Alchemy profile setup](https://alchemy.run/cloudflare/setup/), [Pinned Cloudflare profile flow](https://github.com/alchemy-run/alchemy/blob/db20b54e8c55e8cede9ef66ad2dd25b7e74d35da/packages/alchemy/src/Cloudflare/Auth/AuthProvider.ts).
