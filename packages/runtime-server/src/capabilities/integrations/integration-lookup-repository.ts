import { Database, integrationCredentialsTable } from "@recount/db";
import { IntegrationId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import type { LinearCredentials } from "#capabilities/connections";

import { Encryption } from "../../encryption/encryption.ts";
import { IntegrationNotFoundError } from "./integration-errors.ts";
import {
  IntegrationCredentialsRow,
  LinearSecretsJson,
} from "./integration-repository.ts";

interface IntegrationLookupRepositoryShape {
  /** Reads a serialized credential payload only for server-side provider execution. */
  readonly getCredentials: (
    integrationId: IntegrationId
  ) => Effect.Effect<LinearCredentials, IntegrationNotFoundError>;
}

export class IntegrationLookupRepository extends Context.Service<
  IntegrationLookupRepository,
  IntegrationLookupRepositoryShape
>()("@recount/runtime-server/integrations/IntegrationLookupRepository") {
  static readonly layer = Layer.effect(
    IntegrationLookupRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const encryption = yield* Encryption;
      const workspaceActor = yield* WorkspaceActor;

      const findCredentialsByIntegrationId = SqlSchema.findOneOption({
        Request: IntegrationId,
        Result: IntegrationCredentialsRow,
        execute: (integrationId) =>
          database.drizzle
            .select()
            .from(integrationCredentialsTable)
            .where(
              and(
                eq(integrationCredentialsTable.integrationId, integrationId),
                eq(
                  integrationCredentialsTable.workspaceId,
                  workspaceActor.workspaceId
                )
              )
            )
            .limit(1)
            .execute(),
      });

      return IntegrationLookupRepository.of({
        getCredentials: Effect.fn("IntegrationLookupRepository.getCredentials")(
          function* (integrationId) {
            const storedCredentials = yield* findCredentialsByIntegrationId(
              integrationId
            ).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () => new IntegrationNotFoundError({ integrationId })
                )
              )
            );

            const plaintext = yield* encryption
              .decrypt(Redacted.value(storedCredentials.credentials))
              .pipe(Effect.orDie);

            const secrets = yield* Schema.decodeEffect(LinearSecretsJson)(
              plaintext
            ).pipe(Effect.orDie);

            return { provider: "linear", secrets } as const;
          }
        ),
      });
    })
  );
}
