import {
  Database,
  integrationCredentialsTable,
  integrationsTable,
} from "@recount/db";
import {
  generateUuid,
  IntegrationCredentialsId,
  IntegrationId,
  WorkspaceActor,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { LinearCredentials } from "#capabilities/connections";

import { EncryptedValue, Encryption } from "../../encryption/encryption.ts";
import { IntegrationNotFoundError } from "./integration-errors.ts";
import { Integration } from "./integration.ts";

export const IntegrationCredentialsRow = Schema.Struct({
  id: IntegrationCredentialsId,
  integrationId: IntegrationId,
  credentials: Schema.RedactedFromValue(EncryptedValue),
});

type IntegrationCredentialsRow = typeof IntegrationCredentialsRow.Type;

/** The row's Integration holds the provider, so only the secrets are stored. */
export const LinearSecretsJson = Schema.fromJsonString(
  LinearCredentials.fields.secrets
);

interface IntegrationRepositoryShape {
  readonly insertIntegration: (
    integration: Integration
  ) => Effect.Effect<Integration>;
  readonly insertCredentials: (params: {
    integrationId: IntegrationId;
    credentials: LinearCredentials;
  }) => Effect.Effect<void>;
  readonly delete: (integration: Integration) => Effect.Effect<void>;
  readonly getById: (
    integrationId: IntegrationId
  ) => Effect.Effect<Integration, IntegrationNotFoundError>;
}

export class IntegrationRepository extends Context.Service<
  IntegrationRepository,
  IntegrationRepositoryShape
>()("@recount/runtime-server/integrations/IntegrationRepository") {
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
            .for("no key update")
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
              LinearSecretsJson
            )(credentials.secrets).pipe(Effect.orDie);

            const encrypted = yield* encryption.encrypt(serializedCredentials);
            const encryptedCredentials = Redacted.make(encrypted);

            yield* insertIntegrationCredentials(
              IntegrationCredentialsRow.make({
                id: IntegrationCredentialsId.make(generateUuid()),
                integrationId,
                credentials: encryptedCredentials,
              })
            ).pipe(Effect.orDie);
          }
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
