import * as Cloudflare from "@alchemy.run/cloudflare";
import * as GitHub from "@alchemy.run/github";
import * as Alchemy from "alchemy";
import * as Secrets from "alchemy/Secrets";
import { Config, Effect, Layer, Redacted } from "effect";

// Stores the credentials for the preview workflow as GitHub Actions secrets.
// The Cloudflare and PlanetScale tokens come from `.env.production`.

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

    // Zero Trust applies to the whole account. Previews add Access applications to it.
    yield* Cloudflare.Access.Organization("access-organization", {
      authDomain: "recount.cloudflareaccess.com",
      name: "Recount",
    });

    // Cloudflare refuses to let a token that Alchemy mints manage other tokens,
    // and presigned uploads mint their own R2 token. So create the Cloudflare
    // token by hand too.
    const cloudflareToken = yield* Config.Redacted("CI_CLOUDFLARE_API_TOKEN");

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
      value: cloudflareToken,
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
