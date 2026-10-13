import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Layer, Schema } from "effect";

import { projectSettings } from "./project-settings.ts";

class DeploymentAccountError extends Schema.TaggedError<DeploymentAccountError>()(
  "DeploymentAccountError",
  { message: Schema.String }
) {}

export const deploymentAccount = Effect.gen(function* () {
  const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;

  const orgId = yield* Config.String("NEON_ORG_ID").pipe(
    Config.withDefault(projectSettings.neonOrgId)
  );

  if (accountId !== projectSettings.cloudflareAccountId) {
    return yield* new DeploymentAccountError({
      message: `Cloudflare account ${accountId} does not match Recount's configured account. Check the default profile and exported credentials.`,
    });
  }

  if (orgId !== projectSettings.neonOrgId) {
    return yield* new DeploymentAccountError({
      message: "NEON_ORG_ID does not match Recount's configured organization.",
    });
  }

  return { accountId, orgId };
});

// Check ownership before the state store can bootstrap or application resources
// can be planned. Local development uses filesystem state instead.
export const remoteState = Layer.unwrap(
  deploymentAccount.pipe(Effect.as(Cloudflare.state()), Effect.orDie)
).pipe(Layer.provide(Cloudflare.CloudflareApiLive()), Layer.orDie);
