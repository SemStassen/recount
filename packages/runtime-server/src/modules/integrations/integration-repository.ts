import {
  Database,
  integrationCredentialsTable,
  integrationsTable,
} from "@recount/db";
import {
  generateUUID,
  IntegrationCredentialsId,
  IntegrationId,
  RepositoryError,
  WorkspaceActor,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import type { Option } from "effect";
import { Context, Effect, Layer, Redacted } from "effect";
import * as S from "effect/Schema";
import { SqlSchema } from "effect/unstable/sql";

import type { EncryptionError } from "#shared/encryption.ts";
import { EncryptedValue, Encryption } from "#shared/encryption.ts";
import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

import {
  IntegrationCredentialsUnreadableError,
  IntegrationNotFoundError,
} from "./integration-errors.ts";
import { Integration, ProviderCredentials } from "./integration.ts";

const IntegrationCredentialsRow = S.Struct({
  id: IntegrationCredentialsId,
  integrationId: IntegrationId,
  credentials: S.Redacted(EncryptedValue),
});
type IntegrationCredentialsRow = typeof IntegrationCredentialsRow.Type;

const ProviderCredentialsJson = S.fromJsonString(ProviderCredentials);

interface IntegrationRepositoryShape {
  readonly insertIntegration: (
    integration: Integration
  ) => Effect.Effect<Integration, RepositoryError.Unexpected>;
  readonly insertCredentials: (params: {
    integrationId: IntegrationId;
    credentials: ProviderCredentials;
  }) => Effect.Effect<void, EncryptionError | RepositoryError.Unexpected>;
  /** Loads a serialized credential payload only for server-side provider execution. */
  readonly loadCredentials: (
    integrationId: IntegrationId
  ) => Effect.Effect<
    ProviderCredentials,
    | IntegrationCredentialsUnreadableError
    | IntegrationNotFoundError
    | RepositoryError.Unexpected
  >;
  readonly delete: (
    integration: Integration
  ) => Effect.Effect<
    void,
    IntegrationNotFoundError | RepositoryError.Unexpected
  >;
  readonly findById: (
    integrationId: IntegrationId
  ) => Effect.Effect<Option.Option<Integration>, RepositoryError.Unexpected>;
}

export class IntegrationRepository extends Context.Service<
  IntegrationRepository,
  IntegrationRepositoryShape
>()("@recount/integrations/IntegrationRepository") {
  static readonly layer = Layer.effect(
    IntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const encryption = yield* Encryption;
      const workspaceActor = yield* WorkspaceActor;

      const insertIntegration = SqlSchema.findOne({
        Request: Integration,
        Result: Integration,
        execute: (integration) =>
          database.drizzle
            .insert(integrationsTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              ...integration,
            })
            .returning()
            .execute(),
      });

      const insertIntegrationCredentials = SqlSchema.findOne({
        Request: IntegrationCredentialsRow,
        Result: S.Void,
        execute: (integrationCredentials) =>
          database.drizzle
            .insert(integrationCredentialsTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              integrationId: integrationCredentials.integrationId,
              credentials: Redacted.value(integrationCredentials.credentials),
            })
            .returning()
            .execute(),
      });

      const findCredentialsByIntegrationId = SqlSchema.findOne({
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

      const deleteIntegration = SqlSchema.findOne({
        Request: IntegrationId,
        Result: S.Void,
        execute: (integrationId) =>
          database.drizzle
            .delete(integrationsTable)
            .where(
              and(
                eq(integrationsTable.id, integrationId),
                eq(integrationsTable.workspaceId, workspaceActor.workspaceId)
              )
            )
            .execute(),
      });

      const findIntegrationById = SqlSchema.findOneOption({
        Request: IntegrationId,
        Result: Integration,
        execute: (integrationId) =>
          database.drizzle
            .select()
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

      return IntegrationRepository.of({
        insertIntegration: Effect.fn("IntegrationRepository.insertIntegration")(
          function* (integration) {
            return yield* insertIntegration(integration).pipe(
              mapFindOneErrors({
                onEmptyResult: (e) =>
                  new RepositoryError.Unexpected({ cause: e }),
              })
            );
          }
        ),
        insertCredentials: Effect.fn("IntegrationRepository.insertCredentials")(
          function* ({ integrationId, credentials }) {
            const serializedCredentials = yield* S.encodeEffect(
              ProviderCredentialsJson
            )(credentials).pipe(Effect.orDie);

            const encryptedCredentials = Redacted.make(
              yield* encryption.encrypt(serializedCredentials)
            );

            yield* insertIntegrationCredentials(
              IntegrationCredentialsRow.make({
                id: IntegrationCredentialsId.make(generateUUID()),
                integrationId,
                credentials: encryptedCredentials,
              })
            ).pipe(
              mapFindOneErrors({
                onEmptyResult: (e) =>
                  new RepositoryError.Unexpected({ cause: e }),
              })
            );
          }
        ),
        loadCredentials: Effect.fn("IntegrationRepository.loadCredentials")(
          function* (integrationId) {
            const storedCredentials = yield* findCredentialsByIntegrationId(
              integrationId
            ).pipe(
              mapFindOneErrors({
                onEmptyResult: () =>
                  new IntegrationNotFoundError({ integrationId }),
              })
            );

            const plaintext = yield* encryption
              .decrypt(Redacted.value(storedCredentials.credentials))
              .pipe(
                Effect.mapError(
                  () =>
                    new IntegrationCredentialsUnreadableError({ integrationId })
                )
              );

            return yield* S.decodeUnknownEffect(ProviderCredentialsJson)(
              plaintext
            ).pipe(
              Effect.mapError(
                () =>
                  new IntegrationCredentialsUnreadableError({ integrationId })
              )
            );
          }
        ),
        delete: Effect.fn("IntegrationRepository.delete")(
          function* (integration) {
            return yield* deleteIntegration(integration.id).pipe(
              mapFindOneErrors({
                onEmptyResult: () =>
                  new IntegrationNotFoundError({
                    integrationId: integration.id,
                  }),
              })
            );
          }
        ),
        findById: Effect.fn("IntegrationRepository.findById")(
          function* (integrationId) {
            return yield* findIntegrationById(integrationId).pipe(
              mapSqlSchemaErrors
            );
          }
        ),
      });
    })
  );
}
