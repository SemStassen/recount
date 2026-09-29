import type { RepositoryError, TransactionError } from "@recount/kernel";
import { generateUUID, IntegrationId, Transaction } from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";

import type { EncryptionError } from "#shared/encryption.ts";

import { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { LinearCredentials } from "./providers/linear/linear-credentials.ts";
import { LinearProvider } from "./providers/linear/linear-provider.ts";
import type { ProviderError } from "./providers/provider.ts";

export const CreateLinearIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUUID()))
    )
  ),
  provider: Schema.Literal("linear"),
  credentials: LinearCredentials,
});

export type CreateLinearIntegrationCommand =
  typeof CreateLinearIntegrationCommand.Type;

export const DeleteIntegrationCommand = Schema.Struct({
  id: IntegrationId,
});

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

interface IntegrationOperationsShape {
  createLinearIntegration: (
    command: CreateLinearIntegrationCommand
  ) => Effect.Effect<
    Integration,
    | EncryptionError
    | ProviderError
    | RepositoryError.Unexpected
    | TransactionError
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
      const transaction = yield* Transaction;
      const integrationRepo = yield* IntegrationRepository;
      const linearProvider = yield* LinearProvider;

      return IntegrationOperations.of({
        createLinearIntegration: Effect.fn(
          "IntegrationOperations.createLinearIntegration"
        )(function* (command) {
          yield* linearProvider.validateCredentials(command.credentials);

          const projects = yield* linearProvider.listProjects(
            command.credentials
          );

          yield* Effect.logInfo(projects);

          return yield* transaction.run(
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
        }),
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
