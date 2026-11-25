import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "@recount/domain/integration";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type {
  CommandOperation,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import { WorkspaceTransaction } from "#sync";

import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

interface IntegrationOperationsShape {
  readonly connect: CommandOperation<
    typeof ConnectIntegrationCommand,
    Integration,
    WorkspaceAccessDeniedError | WorkspaceBusyError
  >;
  readonly disconnect: CommandOperation<
    typeof DisconnectIntegrationCommand,
    void,
    WorkspaceAccessDeniedError | WorkspaceBusyError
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
      const workspaceTransaction = yield* WorkspaceTransaction;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      return IntegrationOperations.of({
        connect: makeCommandOperation(
          ConnectIntegrationCommand,
          workspaceActor,
          Effect.fn("IntegrationOperations.connect")(function* ({
            integrationId,
            credentials,
          }) {
            yield* Effect.scoped(
              Effect.gen(function* () {
                const connectorApi = yield* connectors.open(credentials);

                yield* connectorApi.getExternalScopeId;
              })
            );

            return yield* workspaceTransaction.run(
              ConnectIntegrationCommand,
              Effect.gen(function* () {
                const integration =
                  yield* integrationRepository.insertIntegration(
                    Integration.make({
                      id: integrationId,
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
        disconnect: makeCommandOperation(
          DisconnectIntegrationCommand,
          workspaceActor,
          Effect.fn("IntegrationOperations.disconnect")(function* ({
            integrationId,
          }) {
            yield* workspaceTransaction.run(
              DisconnectIntegrationCommand,
              Effect.gen(function* () {
                const integration =
                  yield* integrationRepository.getById(integrationId);

                yield* integrationRepository.delete(integration);
              })
            );
          })
        ),
      });
    })
  );
}
