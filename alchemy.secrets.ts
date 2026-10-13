import { Buffer } from "node:buffer";

import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import * as Secrets from "alchemy/Secrets";
import { Effect, Redacted } from "effect";

import {
  applicationSecretEnvironment,
  applicationSecretIds,
  applicationSecretsStack,
} from "./infra/application-secrets.ts";
import { remoteState } from "./infra/deployment-account.ts";

// Run by an operator during setup/rotation, never by PR or release jobs.
export default Alchemy.Stack(
  applicationSecretsStack,
  {
    providers: Cloudflare.providers(),
    secrets: [Secrets.ProcessEnv()],
    state: remoteState,
  },
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;
    const environment = applicationSecretEnvironment(stage);

    const store = yield* Cloudflare.SecretsStore.Store(
      "application-secret-store"
    );

    // Random resources preserve their generated values in encrypted remote
    // state. Rerunning setup must never regenerate an encryption key.
    const auth = yield* Alchemy.Random("auth-secret-source", {
      bytes: 48,
    }).pipe(Alchemy.RemovalPolicy.retain());

    const key = yield* Alchemy.Random("encryption-key-source", {
      bytes: 32,
    }).pipe(Alchemy.RemovalPolicy.retain());

    yield* Cloudflare.SecretsStore.Secret(applicationSecretIds.auth, {
      store,
      name: `recount-${environment}-auth-secret`,
      value: auth.text,
      scopes: ["workers"],
    }).pipe(Alchemy.RemovalPolicy.retain());

    yield* Cloudflare.SecretsStore.Secret(applicationSecretIds.encryption, {
      store,
      name: `recount-${environment}-encryption-key`,
      value: key.text.pipe(
        Output.map((text) =>
          Redacted.make(
            Buffer.from(Redacted.value(text), "hex").toString("base64")
          )
        )
      ),
      scopes: ["workers"],
    }).pipe(Alchemy.RemovalPolicy.retain());

    // Secret values and references are deliberately not exported.
    return {};
  })
);
