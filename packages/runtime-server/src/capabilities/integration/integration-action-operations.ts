import * as actionCommands from "@recount/domain/integration/action-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperationsOf } from "#command/workspace-action-operation";

import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

export class IntegrationActionOperations extends Context.Service<
  IntegrationActionOperations,
  WorkspaceActionOperationsOf<typeof actionCommands>
>()("@recount/runtime-server/integration/IntegrationActionOperations") {
  static readonly layer = Layer.effect(
    IntegrationActionOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      return IntegrationActionOperations.of({
        "integration/ConnectIntegration": yield* makeWorkspaceActionOperation(
          actionCommands.ConnectIntegrationCommand,
          {
            *prepare({ credentials }) {
              yield* Effect.scoped(
                Effect.gen(function* () {
                  const connectorApi = yield* connectors.open(credentials);

                  yield* connectorApi.getExternalScopeId;
                })
              );
            },
            *apply({ integrationId, credentials }) {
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
            },
          }
        ),
        "integration/DisconnectIntegration":
          yield* makeWorkspaceActionOperation(
            actionCommands.DisconnectIntegrationCommand,
            {
              *apply({ integrationId }) {
                const integration =
                  yield* integrationRepository.getById(integrationId);

                yield* integrationRepository.delete(integration);
              },
            }
          ),
      });
    })
  );
}
