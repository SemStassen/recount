import {
  requirePermission,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import type { ProviderCredentialsRejectedError } from "#capabilities/connector";

import type {
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
} from "./commands.ts";
import type { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

interface IntegrationOperationsShape {
  createIntegration: (
    command: CreateIntegrationCommand
  ) => Effect.Effect<
    Integration,
    AuthorizationError | ProviderCredentialsRejectedError
  >;
  deleteIntegration: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<void, AuthorizationError | IntegrationNotFoundError>;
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
        createIntegration: Effect.fn("IntegrationOperations.createIntegration")(
          function* ({ id, credentials }) {
            yield* requirePermission(workspaceActor, "manageIntegrations");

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
          }
        ),
        deleteIntegration: Effect.fn("IntegrationOperations.deleteIntegration")(
          function* ({ id }) {
            yield* requirePermission(workspaceActor, "manageIntegrations");

            const integration = yield* integrationRepository.getById(id);

            yield* integrationRepository.delete(integration);
          },
          transaction.run
        ),
      });
    })
  );
}
