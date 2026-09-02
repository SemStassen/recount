import { Database } from "@recount/db";
import { generateUUID, IntegrationId, RepositoryError } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";
import * as S from "effect/Schema";

import type { EncryptionError } from "#shared/encryption.ts";

import { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { LinearCredentials } from "./providers/linear/linear-credentials.ts";
import { LinearProvider } from "./providers/linear/linear-provider.ts";
import type { ProviderError } from "./providers/provider.ts";

const CreateLinearIntegrationCommand = S.Struct({
  id: IntegrationId.pipe(
    S.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUUID()))
    )
  ),
  provider: S.Literal("linear"),
  credentials: LinearCredentials,
});

export const CreateIntegrationCommand = S.Union([
  CreateLinearIntegrationCommand,
]);
export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = S.Struct({
  id: IntegrationId,
});
export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

interface IntegrationOperationsShape {
  createIntegration: (
    command: CreateIntegrationCommand
  ) => Effect.Effect<
    Integration,
    EncryptionError | ProviderError | RepositoryError.Unexpected
  >;
  deleteIntegration: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<
    void,
    IntegrationNotFoundError | RepositoryError.Unexpected
  >;
}

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  IntegrationOperationsShape
>()("@recount/integrations/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const database = yield* Database;
      const integrationRepo = yield* IntegrationRepository;
      const linearProvider = yield* LinearProvider;

      return IntegrationOperations.of({
        createIntegration: Effect.fn("IntegrationOperations.createIntegration")(
          function* (command) {
            yield* linearProvider.validateCredentials(command.credentials);

            return yield* database.withTransaction(
              Effect.gen(function* () {
                const integration = yield* integrationRepo.insertIntegration(
                  Integration.make({
                    id: command.id,
                    provider: command.provider,
                  })
                );

                yield* integrationRepo.insertCredentials({
                  integrationId: integration.id,
                  credentials: command.credentials,
                });

                return integration;
              })
            );
          },
          Effect.catchTags({
            "db/DatabaseError": (error) =>
              Effect.fail(new RepositoryError.Unexpected({ cause: error })),
          })
        ),
        deleteIntegration: Effect.fn("IntegrationOperations.deleteIntegration")(
          function* (command) {
            const integration = yield* integrationRepo
              .findById(command.id)
              .pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(
                        new IntegrationNotFoundError({
                          integrationId: command.id,
                        })
                      ),
                    onSome: Effect.succeed,
                  })
                )
              );

            yield* integrationRepo.delete(integration);

            return yield* Effect.void;
          }
        ),
      });
    })
  );
}
