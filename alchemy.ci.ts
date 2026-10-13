import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import * as Neon from "alchemy/Neon";
import * as Secrets from "alchemy/Secrets";
import { Config, Effect, Layer, Schema } from "effect";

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
    const zoneId = yield* Config.NonEmptyString("CLOUDFLARE_ZONE_ID");

    const orgId = yield* Config.String("NEON_ORG_ID").pipe(
      Config.withDefault("")
    );

    const neonBootstrapKey = yield* Config.schema(
      Schema.Redacted(Schema.NonEmptyString),
      "NEON_API_KEY"
    );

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
      CLOUDFLARE_WORKERS_SUBDOMAIN: yield* Config.NonEmptyString(
        "CLOUDFLARE_WORKERS_SUBDOMAIN"
      ),
      NEON_ORG_ID: orgId,
      VITE_POSTHOG_KEY: yield* Config.NonEmptyString("VITE_POSTHOG_KEY"),
      VITE_POSTHOG_HOST: yield* Config.NonEmptyString("VITE_POSTHOG_HOST"),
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
  })
);
