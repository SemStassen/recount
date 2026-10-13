import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import * as Neon from "alchemy/Neon";
import * as Provider from "alchemy/Provider";
import * as Secrets from "alchemy/Secrets";
import { Effect, Layer } from "effect";

import { projectSettings } from "./infra/project-settings.ts";

// Operator-only bootstrap. CI never receives token-administration rights.
export default Alchemy.Stack(
  "RecountCI",
  {
    providers: GitHub.providers().pipe(
      Layer.provideMerge(Cloudflare.providers()),
      Layer.provideMerge(Neon.providers())
    ),
    secrets: [Secrets.ProcessEnv()],
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;

    if (stage !== "bootstrap") {
      return yield* Effect.die(
        new Error("CI provisioning requires stage bootstrap.")
      );
    }

    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;

    const zoneId = yield* Cloudflare.Zone.resolveZoneId({
      accountId,
      zone: projectSettings.zone,
      hostname: projectSettings.zone,
    });

    const subdomainProvider = yield* Provider.findProvider(
      Cloudflare.Workers.Subdomain
    );

    // @effect-diagnostics-next-line anyUnknownInErrorContext:off -- Native provider.list declares its upstream error as any; this boundary fails setup on discovery errors.
    const subdomains = yield* subdomainProvider.list().pipe(Effect.orDie);
    const subdomain = subdomains.find((entry) => entry.accountId === accountId);

    if (subdomain === undefined) {
      return yield* Effect.die(
        new Error(
          "Register a workers.dev subdomain in this Cloudflare account before setup."
        )
      );
    }

    const orgId = projectSettings.neonOrgId;

    const neonBootstrapKey = yield* Effect.flatten(Neon.Credentials).pipe(
      Effect.map((credentials) => credentials.apiKey),
      Effect.provide(Neon.fromAuthProvider())
    );

    yield* GitHub.Environment("production", {
      owner: "SemStassen",
      repository: "recount",
      name: "production",
      deploymentBranchPolicy: { customBranchPolicies: ["main"] },
    });
    yield* GitHub.Environment("preview", {
      owner: "SemStassen",
      repository: "recount",
      name: "preview",
    });

    const cloudflareToken = yield* Cloudflare.ApiToken.AccountApiToken(
      "deployment-token",
      {
        accountId,
        name: "recount-github-actions",
        policies: [
          {
            effect: "allow",
            permissionGroups: [
              "Workers Scripts Write",
              "Secrets Store Write",
              "Hyperdrive Write",
              "Workers Tail Read",
            ],
            resources: { [`com.cloudflare.api.account.${accountId}`]: "*" },
          },
          {
            effect: "allow",
            permissionGroups: ["Zone Read", "Workers Routes Write"],
            resources: {
              [`com.cloudflare.api.account.${accountId}`]: {
                [`com.cloudflare.api.account.zone.${zoneId}`]: "*",
              },
            },
          },
        ],
      }
    );

    yield* GitHub.Secret("cloudflare-token", {
      owner: "SemStassen",
      repository: "recount",
      name: "CLOUDFLARE_API_TOKEN",
      value: cloudflareToken.value,
    });

    // Personal keys have no provisioning resource in the pinned provider.
    // Organization keys can be minted directly when an organization is chosen.
    const neonKey =
      orgId === ""
        ? neonBootstrapKey
        : (yield* Neon.OrganizationApiKey("deployment-key", {
            orgId,
            name: "recount-github-actions",
          })).key;

    yield* GitHub.Secret("neon-key", {
      owner: "SemStassen",
      repository: "recount",
      name: "NEON_API_KEY",
      value: neonKey,
    });

    const variables = {
      CLOUDFLARE_ACCOUNT_ID: accountId,
      CLOUDFLARE_WORKERS_SUBDOMAIN: subdomain.subdomain,
      NEON_ORG_ID: orgId,
      VITE_POSTHOG_KEY: projectSettings.posthog.key,
      VITE_POSTHOG_HOST: projectSettings.posthog.host,
    };

    for (const [name, value] of Object.entries(variables)) {
      if (value !== "") {
        yield* GitHub.Variable(name, {
          owner: "SemStassen",
          repository: "recount",
          name,
          value,
        });
      }
    }

    return {};
  }).pipe(Effect.orDie)
);
