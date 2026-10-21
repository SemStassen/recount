# Deployment

The [Alchemy stack](../../alchemy.run.ts) deploys separate API and web Workers at **https://client-api.recount.dev** and **https://app.recount.dev**, backed by PlanetScale Postgres and Hyperdrive. Production uses the `prod` stage and is deployed manually; each pull request gets a preview stage `pr-<n>` from the [preview workflow](../../.github/workflows/preview.yml).

Production releases are manual; coordinate with other maintainers so deployments do not overlap. There is no local or cross-machine deployment lock.

## Deployment credentials

Local development needs no cloud credentials; follow [development setup](development.md). Remote deployment uses three Alchemy profiles, each connected in Alchemy's native profile editor:

| Profile | Used by | Providers |
| --- | --- | --- |
| `prod` | `deploy:prod`, `deploy:plan` | Cloudflare (OAuth), PlanetScale (OAuth) |
| `default` | `deploy:preview`, `destroy:preview` | Cloudflare (OAuth), PlanetScale (OAuth), GitHub (GitHub CLI) |
| `admin` | `deploy:github` | Cloudflare (API token), GitHub (GitHub CLI) |

```sh
cp .env.production.example .env.production
vpx alchemy profile create prod
vpx alchemy profile edit --profile prod
vpx alchemy profile edit --profile default
vpx alchemy profile create admin
vpx alchemy profile edit --profile admin
```

Choose **All Scopes** for Cloudflare OAuth; the basic scopes omit Email Sending and Access. For PlanetScale, choose the organization that owns the `recount` database. `default` needs GitHub because a local run on a workflow-created preview deletes its pull request comment; run `gh auth login` before choosing the GitHub CLI method. `admin` mints the CI token, which Cloudflare OAuth cannot do, so connect Cloudflare with **API Token or API Key**: an account API token named `alchemy-admin` with all permissions on the Recount account and its zones, or the Global API Key. Treat it like a root credential and use it only for `deploy:github`.

The selected Cloudflare account must have an active `recount.dev` zone and Workers subdomain. Exported provider credentials can override profiles, so leave them unset for normal manual deployment.

Production and preview domains are derived from the `recount.dev` zone in [domain declarations](../../deployment/domains.ts). The ignored root `.env.production` holds public analytics settings and the preview CI token values; previews read the committed `.env.preview`, which keeps analytics off; analytics stays disabled without a PostHog project key. Alchemy supplies the web app's API URL. Shell values override dotenv values. Review conflicting DNS before attaching custom domains.

Cloudflare credentials must cover Workers, Hyperdrive, custom domains, Email Sending, and Alchemy's shared state Worker, Durable Objects, and Secrets Store; previews also need Access apps and policies. PlanetScale credentials must be able to create roles on the `recount` database. Worker edit permission alone is insufficient; review the pinned provider's plan before reducing permissions.

## Production secrets

In the selected Cloudflare account, open **Secrets Store**, create its account store if needed, and add these secrets with the **Workers** scope:

| Secret name          | Value                                                |
| -------------------- | ---------------------------------------------------- |
| `BETTER_AUTH_SECRET` | A strong random secret containing at least 32 bytes  |
| `ENCRYPTION_KEY`     | Canonical base64 encoding of exactly 32 random bytes |

Generate new installation keys with your password manager and save an independent recovery copy. If retaining existing database data, use its original keys without rotation. Changing the auth secret can invalidate sessions; replacing the encryption key makes existing integration credentials unreadable without re-encryption. Cloudflare does not reveal stored plaintext through its dashboard or management API. [Cloudflare Secrets Store](https://developers.cloudflare.com/secrets-store/manage-secrets/).

The [API bindings](../../apps/api/src/application-secrets.ts) reference these account-managed keys by name and read them inside each invocation. No production secret-value dotenv file or sync task is needed; application stack removal does not delete the keys. Local development reads `.env.development` without Cloudflare access.

Provider credentials belong in Alchemy profiles, not these runtime secrets. Alchemy creates its own state-store secrets; do not create, rename, or replace them yourself.

## Release commands

Check and deploy production:

```sh
vp run deploy:prod
```

The [task](../../package.json) runs documentation and static checks, then invokes native Alchemy deployment with the `prod` profile. Alchemy builds the API and web, asks for approval, and applies that plan. Use `vp run ready` for tests and desktop builds too. Release reviewed, committed code and leave the checkout unchanged during deployment.

The stack rejects remote stages other than `prod` and `pr-<n>` and prevents local development from using production state. Production disables `workers.dev` and preview URLs.

For a standalone native plan:

```sh
vp run deploy:plan
```

Alchemy planning can initialize or upgrade shared state infrastructure and may prompt separately. Declining application deployment does not undo that provider setup. Use `--yes` only when intentionally bypassing native confirmation.

After deployment, test browser login and reload; HTTP health checks do not prove authentication or email delivery.

## Migrations and recovery

[PlanetScale declarations](../../deployment/planetscale-database.ts) retain one single-node `PS_5` Postgres database in `eu-central` (Frankfurt) with deletion protection. Generate migrations with `vp run @recount/db#db:generate`, then review and commit SQL. Alchemy applies them before starting Hyperdrive/API.

Changing accounts or stages selects different state, not an automatic ownership transfer. Inspect creation, adoption, replacement, and migration plans before approving; preserve the existing database and application keys when retaining data.

Use forward-compatible migrations because the previous API serves while they apply. Deployment is ordered, not atomic; rollback of application code does not roll back SQL. The production database and its application role are retained on stack removal, which does not protect against in-place destructive changes. Inspect state and the next plan before retrying a failed or interrupted deployment; applied migrations and resources remain applied.

## Pull request previews

The preview workflow deploys `pr-<n>` when a pull request opens or updates and destroys it when the pull request closes. Previews serve `pr-<n>-app.recount.dev` and `pr-<n>-api.recount.dev`, so auth cookies stay same-site, and workflow runs comment both URLs on the pull request.

Each preview gets its own empty logical database `pr_<n>` on the production node, created by the [preview database resource](../../deployment/preview-database.ts) with that pull request's migrations and dropped on close. Previews add no PlanetScale cost but share the production node's CPU, memory, and storage, and their roles inherit `postgres`, so a preview can reach production data. This is accepted for now; previews are planned to move to their own shared PlanetScale branch later. Production must be deployed and `vp run deploy:github` run once before the first preview, because previews reference the production database and need the Zero Trust organization.

To deploy or remove a preview without GitHub Actions, check out the pull request's branch and pass its stage:

```sh
vp run deploy:preview pr-24
vp run destroy:preview pr-24
```

Local and workflow runs share Alchemy's Cloudflare state, so either can update or destroy a preview the other created. Local runs post no pull request comment.

Cloudflare Access gates each preview web app to the emails in [preview access](../../deployment/preview-access.ts), who sign in with a one-time PIN. Preview APIs stay public behind Recount's own login.

GitHub Actions needs `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PLANETSCALE_ORGANIZATION`, `PLANETSCALE_API_TOKEN_ID`, and `PLANETSCALE_API_TOKEN`. [CI secret declarations](../../stacks/github.ts) set up the Zero Trust organization (`recount.cloudflareaccess.com`), mint a scoped Cloudflare token, and write all five repository secrets:

```sh
vp run deploy:github
```

It uses the `admin` profile and reads the `CI_PLANETSCALE_*` values from `.env.production`. Before the first run:

1. Enable Zero Trust once in the Cloudflare dashboard with the team name `recount` (Free plan). Its API refuses Access calls until then, so Alchemy cannot do this step.
2. Create a PlanetScale service token named `recount-github-previews` with these accesses on the `recount` database: `read_database`, `read_branch`, `connect_production_branch` (create preview roles on the production branch), and `delete_production_branch_password` (drop them on destroy). Alchemy has no resource for PlanetScale service tokens.

Repository Actions only need to run the preview workflow; there is no other CI.

## Email sending

[Email declarations](../../deployment/email.ts) configure Cloudflare Email Sending for `recount.dev` and restrict the notifications Worker's binding to `notifications@recount.dev`. This requires the Workers Paid plan and Email Sending entitlement. Sending-domain onboarding manages outbound authentication and bounce DNS, not inbound routing or apex MX records. Review existing SPF, DKIM, and DMARC configuration before approving the plan. Existing sending domains require explicit Alchemy adoption; do not adopt unrelated resources.

Message previews are disabled because emails contain OTPs and invitation links. The [notifications Worker](../../apps/notifications/src/worker.ts) owns rendering and delivery; the API implements the shared `Mailer` contract with an Alchemy-managed service binding. Notifications have no public domain, workers.dev URL, or preview URL. The notifications deployment depends on the sending-domain configuration; confirm that Cloudflare reports the domain enabled and test delivery to an address that is not a verified routing destination before public onboarding. DNS verification can lag deployment. No runtime email API token is needed: the Worker uses its native binding. Local development overrides delivery with the logging layer described in [development setup](development.md).

## Application limits

Authentication awaits email submission; invitation email remains best-effort after the current top-level mutation commits. Submission is not proof of inbox delivery. Durable delivery, automatic retries, and delivery tracking are not implemented. Desktop packaging, signing/notarization, and native sidecar releases remain separate work. The [Screenpipe licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint) is unchanged.
