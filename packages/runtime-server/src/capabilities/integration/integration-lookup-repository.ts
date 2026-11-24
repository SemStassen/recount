import {
  Database,
  integrationCredentialsTable,
  integrationsTable,
} from "@recount/db";
import type { LinearCredentials } from "@recount/domain/connector";
import { IntegrationProvider } from "@recount/domain/connector";
import { IntegrationNotFoundError } from "@recount/domain/integration";
import { IntegrationId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Redacted, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { Encryption } from "#encryption";

import {
  IntegrationCredentialsRow,
  LinearSecretsJson,
} from "./integration-row.ts";

const StoredIntegrationCredentialsRow = Schema.Struct({
  ...IntegrationCredentialsRow.fields,
  provider: IntegrationProvider.pick(["linear"]),
});

interface IntegrationLookupRepositoryShape {
  /** Reads a serialized credential payload only for server-side provider execution. */
  readonly getCredentials: (
    integrationId: IntegrationId
  ) => Effect.Effect<LinearCredentials, IntegrationNotFoundError>;
  readonly getProvider: (
    integrationId: IntegrationId
  ) => Effect.Effect<"linear", IntegrationNotFoundError>;
}

export class IntegrationLookupRepository extends Context.Service<
  IntegrationLookupRepository,
  IntegrationLookupRepositoryShape
>()("@recount/runtime-server/integration/IntegrationLookupRepository") {
  static readonly layer = Layer.effect(
    IntegrationLookupRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const encryption = yield* Encryption;
      const workspaceActor = yield* WorkspaceActor;

      const findCredentialsByIntegrationId = SqlSchema.findOneOption({
        Request: IntegrationId,
        Result: StoredIntegrationCredentialsRow,
        execute: (integrationId) =>
          database.drizzle
            .select({
              integrationId: integrationCredentialsTable.integrationId,
              credentials: integrationCredentialsTable.credentials,
              provider: integrationsTable.provider,
            })
            .from(integrationCredentialsTable)
            .innerJoin(
              integrationsTable,
              and(
                eq(
                  integrationsTable.id,
                  integrationCredentialsTable.integrationId
                ),
                eq(
                  integrationsTable.workspaceId,
                  integrationCredentialsTable.workspaceId
                )
              )
            )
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

      const findProviderByIntegrationId = SqlSchema.findOneOption({
        Request: IntegrationId,
        Result: Schema.Struct({
          provider: IntegrationProvider.pick(["linear"]),
        }),
        execute: (integrationId) =>
          database.drizzle
            .select({ provider: integrationsTable.provider })
            .from(integrationsTable)
            .where(
              and(
                eq(integrationsTable.id, integrationId),
                eq(integrationsTable.workspaceId, workspaceActor.workspaceId)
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

            return { provider: storedCredentials.provider, secrets } as const;
          }
        ),
        getProvider: Effect.fn("IntegrationLookupRepository.getProvider")(
          function* (integrationId) {
            const maybeIntegration = yield* findProviderByIntegrationId(
              integrationId
            ).pipe(Effect.orDie);

            if (Option.isNone(maybeIntegration)) {
              return yield* new IntegrationNotFoundError({ integrationId });
            }

            return maybeIntegration.value.provider;
          }
        ),
      });
    })
  );
}
