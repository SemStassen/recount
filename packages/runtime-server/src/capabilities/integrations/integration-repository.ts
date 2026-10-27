import {
  Database,
  integrationCredentialsTable,
  integrationsTable,
} from "@recount/db";
import {
  generateUUID,
  IntegrationCredentialsId,
  IntegrationId,
  WorkspaceActor,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { EncryptedValue, Encryption } from "../../encryption/encryption.ts";
import {
  IntegrationCredentialsUnreadableError,
  IntegrationNotFoundError,
} from "./integration-errors.ts";
import { Integration } from "./integration.ts";
import { ApiKeyCredentials } from "./providers/api-key-credentials.ts";

const IntegrationCredentialsRow = Schema.Struct({
  id: IntegrationCredentialsId,
  integrationId: IntegrationId,
  credentials: Schema.RedactedFromValue(EncryptedValue),
});

type IntegrationCredentialsRow = typeof IntegrationCredentialsRow.Type;

const ApiKeyCredentialsJson = Schema.fromJsonString(ApiKeyCredentials);

interface IntegrationRepositoryShape {
  readonly insertIntegration: (
    integration: Integration
  ) => Effect.Effect<Integration>;
  readonly insertCredentials: (params: {
    integrationId: IntegrationId;
    credentials: ApiKeyCredentials;
  }) => Effect.Effect<void>;
  /** Reads a serialized credential payload only for server-side provider execution. */
  readonly getCredentials: (
    integrationId: IntegrationId
  ) => Effect.Effect<
    ApiKeyCredentials,
    IntegrationCredentialsUnreadableError | IntegrationNotFoundError
  >;
  readonly delete: (
    integration: Integration
  ) => Effect.Effect<void, IntegrationNotFoundError>;
  readonly getById: (
    integrationId: IntegrationId
  ) => Effect.Effect<Integration, IntegrationNotFoundError>;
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
              createdByWorkspaceMemberId: workspaceActor.workspaceMemberId,
              ...integration,
            })
            .returning()
            .execute(),
      });

      const insertIntegrationCredentials = SqlSchema.findOne({
        Request: IntegrationCredentialsRow,
        Result: Schema.Void,
        execute: (integrationCredentials) =>
          database.drizzle
            .insert(integrationCredentialsTable)
            .values({
              ...integrationCredentials,
              workspaceId: workspaceActor.workspaceId,
            })
            .returning()
            .execute(),
      });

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

      const deleteIntegration = SqlSchema.void({
        Request: IntegrationId,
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
            return yield* insertIntegration(integration).pipe(Effect.orDie);
          }
        ),
        insertCredentials: Effect.fn("IntegrationRepository.insertCredentials")(
          function* ({ integrationId, credentials }) {
            const serializedCredentials = yield* Schema.encodeEffect(
              ApiKeyCredentialsJson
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
            ).pipe(Effect.orDie);
          }
        ),
        getCredentials: Effect.fn("IntegrationRepository.getCredentials")(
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

            const plaintext = yield* encryption.decrypt(
              Redacted.value(storedCredentials.credentials)
            );

            return yield* Schema.decodeEffect(ApiKeyCredentialsJson)(plaintext);
          },
          (effect, integrationId) =>
            Effect.catchTags(effect, {
              DecryptionError: () =>
                Effect.fail(
                  new IntegrationCredentialsUnreadableError({ integrationId })
                ),
              SchemaError: () =>
                Effect.fail(
                  new IntegrationCredentialsUnreadableError({ integrationId })
                ),
            })
        ),
        delete: Effect.fn("IntegrationRepository.delete")(
          function* (integration) {
            return yield* deleteIntegration(integration.id).pipe(Effect.orDie);
          }
        ),
        getById: Effect.fn("IntegrationRepository.getById")(
          function* (integrationId) {
            return yield* findIntegrationById(integrationId).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () => new IntegrationNotFoundError({ integrationId })
                )
              )
            );
          }
        ),
      });
    })
  );
}
