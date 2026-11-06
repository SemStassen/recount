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
  readonly createIntegration: CommandOperation<
    typeof CreateIntegrationCommand,
    Integration
  >;
  readonly deleteIntegration: CommandOperation<
    typeof DeleteIntegrationCommand,
    void
  >;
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

      return IntegrationOperations.of({
        createIntegration: makeCommandOperation(
          CreateIntegrationCommand,
          workspaceActor,
          Effect.fn("IntegrationOperations.createIntegration")(function* ({
            input: { id, credentials },
          }) {
            yield* Effect.scoped(
              Effect.gen(function* () {
                const connectorApi = yield* connectors.open(credentials);

                yield* connectorApi.getExternalScopeId;
              })
            );

            return yield* transaction.run(
              Effect.gen(function* () {
                const integration =
                  yield* integrationRepository.insertIntegration(
                    Integration.make({
                      id,
                      provider: credentials.provider,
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
        deleteIntegration: makeCommandOperation(
          DeleteIntegrationCommand,
          workspaceActor,
          Effect.fn("IntegrationOperations.deleteIntegration")(function* ({
            input: { id },
          }) {
            const integration = yield* integrationRepository.getById(id);

            yield* integrationRepository.delete(integration);
          }, transaction.run)
        ),
      });
    })
  );
}
