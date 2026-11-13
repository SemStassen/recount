import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";

import {
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
} from "./commands.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

interface IntegrationOperationsShape {
  readonly create: CommandOperation<
    typeof CreateIntegrationCommand,
    Integration
  >;
  readonly delete: CommandOperation<typeof DeleteIntegrationCommand, void>;
}

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  IntegrationOperationsShape
>()("@recount/runtime-server/integration/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const transaction = yield* Transaction;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      return IntegrationOperations.of({
        create: makeCommandOperation(
          CreateIntegrationCommand,
          workspaceActor,
          Effect.fn("IntegrationOperations.create")(function* ({
            input: { id, credentials },
          }) {
            yield* Effect.scoped(
              Effect.gen(function* () {
                const connectorApi = yield* connectors.open(credentials);

                yield* connectorApi.getExternalScopeId;
              })
            );

            return yield* withTransaction(
              Effect.gen(function* () {
                const integration =
                  yield* integrationRepository.insertIntegration(
                    Integration.make({
                      id,
                      provider: credentials.provider,
                      createdByWorkspaceMemberId:
                        workspaceActor.workspaceMemberId,
                    })
                  );

                yield* integrationRepository.insertCredentials({
                  integrationId: integration.id,
                  credentials,
                });

                return integration;
              })
            );
          })
        ),
        delete: makeCommandOperation(
          DeleteIntegrationCommand,
          workspaceActor,
          Effect.fn("IntegrationOperations.delete")(function* ({
            input: { id },
          }) {
            const integration = yield* integrationRepository.getById(id);

            yield* integrationRepository.delete(integration);
          }, withTransaction)
        ),
      });
    })
  );
}
