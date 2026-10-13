# Alchemy CI reference patterns

Verified 2026-10-13. This note compares official authentication guidance with concrete deployment examples. It does not establish implementation policy. Reference repositories change independently of Recount's pinned Alchemy `2.0.0-beta.83`; source links below pin inspected commits.

## Official Alchemy guidance

Alchemy's CI guide explicitly recommends a separate `admin` profile for bootstrapping credentials. That profile can mint provider tokens; the normal `default` profile should use narrower credentials for everyday deployment. Cloudflare OAuth is suitable for normal authentication but cannot manage API tokens. A dedicated local GitHub stack provisions CI credentials and writes repository secrets and variables. These are explicit recommendations, not conclusions drawn from example naming. [CI guide](https://alchemy.run/environments/ci/#set-up-an-admin-profile)

`default` is the built-in fallback profile. An explicit `--profile` or `ALCHEMY_PROFILE` overrides it. Profiles select authentication; stages select deployed instances. With `CI=true`, Alchemy resolves provider credentials from environment variables and does not use local profiles. Consequently, a CI job does not need a profile named `ci`, `production`, or `recount-admin`. [Profiles](https://alchemy.run/environments/profiles/)

## Effect-TS Janitor

Inspected commit `7cd75c30677a91e90d06816dbe3db53b01f20d71`.

Janitor's production workflow follows a successful `Check` run on `main`, deploys the exact checked SHA, uses the GitHub `production` environment, and serializes production deployments with cancellation disabled. Cloudflare authentication comes from GitHub variables and secrets; remaining configuration comes through Infisical with GitHub OIDC. The deployment command has an explicit `production` stage and no profile argument. This is evidence of environment-based CI authentication, not evidence of a particular local profile name. [Deployment workflow](https://github.com/Effect-TS/janitor/blob/7cd75c30677a91e90d06816dbe3db53b01f20d71/.github/workflows/deploy.yml)

The stack composes native Cloudflare, Command, Docker, and Neon providers. It uses Cloudflare remote state outside development, and local state in development. Production secrets are resolved through a native Infisical integration. Recount can use the same provider composition and state pattern without adopting another secrets vendor. [Alchemy stack](https://github.com/Effect-TS/janitor/blob/7cd75c30677a91e90d06816dbe3db53b01f20d71/alchemy.run.ts)

## T3 Code

Inspected commit `380bba368a9071828616b1b03bde1876cc0af4c8`; examined the relay deployment, not every application deployment in the repository.

The relay's workflow deploys on pushes to `main`, guards manual runs against other branches, uses the GitHub `production` environment, and serializes deployments with cancellation disabled. Its Alchemy command selects `prod`; provider credentials are injected from GitHub secrets and variables, with no profile argument. [Relay deployment workflow](https://github.com/pingdotgg/t3code/blob/380bba368a9071828616b1b03bde1876cc0af4c8/.github/workflows/deploy-relay.yml)

The relay stack uses native Cloudflare, Axiom, Drizzle, and PlanetScale providers with Cloudflare remote state. Its guide explicitly says PRs do not deploy relay stages; developer stages are deployed locally. Therefore this relay is a useful production deployment reference, but does not substantiate a native PR preview or cleanup design. [Relay stack](https://github.com/pingdotgg/t3code/blob/380bba368a9071828616b1b03bde1876cc0af4c8/infra/relay/alchemy.run.ts), [relay deployment guide](https://github.com/pingdotgg/t3code/blob/380bba368a9071828616b1b03bde1876cc0af4c8/infra/relay/README.md#deployment-ci)

## Recommendation for Recount

Use Alchemy's conventional names where they describe credential privilege: `admin` for credential bootstrap, `default` for normal local work. Put that distinction into project commands so setting up another device does not depend on remembering profile flags. CI should continue using the scoped credentials created by the bootstrap stack, rather than copying either profile.

Keep Recount's existing descriptive resource names and `production` stage; neither reference establishes that renaming deployed resources to match `prod` is beneficial. Use the official CI guide for lifecycle intent, and the reference workflows for exact commit deployment, production guards, serialized updates, and native provider composition. Retain Recount's stronger PR lifecycle handling and Cloudflare Secrets Store integration where supported by the pinned provider.
