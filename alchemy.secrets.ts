import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Secrets from "alchemy/Secrets";
import { Config, Effect, Redacted, Schema } from "effect";
import { Base64 } from "effect/encoding";

import {
  applicationSecretEnvironment,
  applicationSecretIds,
  applicationSecretsStack,
} from "./infra/application-secrets.ts";

// Run by an operator during setup/rotation, never by PR or release jobs.
export default Alchemy.Stack(
  applicationSecretsStack,
  {
    providers: Cloudflare.providers(),
    secrets: [Secrets.ProcessEnv()],
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;
    const environment = applicationSecretEnvironment(stage);

    const store = yield* Cloudflare.SecretsStore.Store(
      "application-secret-store"
    );

    const auth = yield* Config.schema(
      Schema.Redacted(Schema.String.check(Schema.isMinLength(32))),
      "BETTER_AUTH_SECRET"
    );

    const key = yield* Config.schema(
      Schema.Redacted(Schema.NonEmptyString),
      "ENCRYPTION_KEY"
    );

    const keyBytes = yield* Effect.fromResult(
      Base64.decode(Redacted.value(key))
    ).pipe(Effect.orDie);

    if (
      keyBytes.byteLength !== 32 ||
      Base64.encode(keyBytes) !== Redacted.value(key)
    ) {
      return yield* Effect.die(
        new Error(
          "ENCRYPTION_KEY must be canonical base64 of exactly 32 bytes."
        )
      );
    }

    yield* Cloudflare.SecretsStore.Secret(applicationSecretIds.auth, {
      store,
      name: `recount-${environment}-auth-secret`,
      value: auth,
      scopes: ["workers"],
    }).pipe(Alchemy.RemovalPolicy.retain());

    yield* Cloudflare.SecretsStore.Secret(applicationSecretIds.encryption, {
      store,
      name: `recount-${environment}-encryption-key`,
      value: key,
      scopes: ["workers"],
    }).pipe(Alchemy.RemovalPolicy.retain());

    // Secret values and references are deliberately not exported.
    return {};
  })
);
