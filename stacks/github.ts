import * as Cloudflare from "@alchemy.run/cloudflare";
import * as GitHub from "@alchemy.run/github";
import { productionWebDomain } from "@recount/deployment/domains";
import * as Alchemy from "alchemy";
import * as Secrets from "alchemy/Secrets";
import { Config, Effect, Layer, Redacted } from "effect";

// Creates the Cloudflare credentials for the preview workflow. Stores them as
// GitHub Actions secrets, with the PlanetScale service token from
// `.env.production`. Deploy this stack from a profile that can create
// Cloudflare API tokens. Deploy again to rotate the Cloudflare token. Destroy
// the stack to revoke it.

const repository = { owner: "SemStassen", repository: "recount" };

export default Alchemy.Stack(
  "RecountGitHub",
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      // oxlint-disable-next-line effecttsgo/layer-merge-all-with-dependencies -- Alchemy Stack supplies the shared HttpClient to provider layers.
      GitHub.providers()
    ),
    secrets: Secrets.DotEnv({ path: ".env.production" }),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;

    const zoneId = yield* Cloudflare.Zone.resolveZoneId({
      accountId,
      zone: undefined,
      hostname: productionWebDomain,
    });

    // Zero Trust applies to the whole account. Previews add Access applications to it.
    yield* Cloudflare.Access.Organization("access-organization", {
      authDomain: "recount.cloudflareaccess.com",
      name: "Recount",
    });

    const account = `com.cloudflare.api.account.${accountId}` as const;

    const cloudflareToken = yield* Cloudflare.ApiToken.AccountApiToken(
      "preview-deploy-token",
      {
        name: "recount-github-previews",
        accountId,
        policies: [
          {
            effect: "allow",
            permissionGroups: [
              "Account Settings Read",
              "Workers Scripts Write",
              "Hyperdrive Write",
              // The uploads bucket, its CORS rule and its custom domain.
              "Workers R2 Storage Write",
              // Presigned uploads mint their own R2 token.
              "Account API Tokens Write",
              // Alchemy's state store reads its own token from Secrets Store.
              "Secrets Store Write",
              // The account group "Access: Apps and Policies Write". A zone
              // group has the same name, and Alchemy selects the zone group.
              { id: "1e13c5124ca64b72b1969a67e8829049" },
            ],
            resources: { [account]: "*" },
          },
          {
            effect: "allow",
            permissionGroups: [
              "Zone Read",
              "DNS Write",
              "Workers Routes Write",
            ],
            resources: {
              [account]: { [`com.cloudflare.api.account.zone.${zoneId}`]: "*" },
            },
          },
        ],
      }
    );

    // Create the PlanetScale token by hand in its dashboard. Give it access to
    // the `recount` database.
    const planetscale = yield* Config.all({
      organization: Config.String("CI_PLANETSCALE_ORGANIZATION"),
      tokenId: Config.String("CI_PLANETSCALE_API_TOKEN_ID"),
      token: Config.Redacted("CI_PLANETSCALE_API_TOKEN"),
    });

    yield* GitHub.Secret("cloudflare-api-token", {
      ...repository,
      name: "CLOUDFLARE_API_TOKEN",
      value: cloudflareToken.value,
    });

    yield* GitHub.Secret("cloudflare-account-id", {
      ...repository,
      name: "CLOUDFLARE_ACCOUNT_ID",
      value: Redacted.make(accountId),
    });

    yield* GitHub.Secret("planetscale-organization", {
      ...repository,
      name: "PLANETSCALE_ORGANIZATION",
      value: Redacted.make(planetscale.organization),
    });

    yield* GitHub.Secret("planetscale-api-token-id", {
      ...repository,
      name: "PLANETSCALE_API_TOKEN_ID",
      value: Redacted.make(planetscale.tokenId),
    });

    yield* GitHub.Secret("planetscale-api-token", {
      ...repository,
      name: "PLANETSCALE_API_TOKEN",
      value: planetscale.token,
    });
  }).pipe(Effect.orDie)
);
