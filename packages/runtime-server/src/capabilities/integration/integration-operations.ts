import * as actionCommands from "@recount/domain/integration/action-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperations } from "#command/workspace-action-operation";

import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  WorkspaceActionOperations<typeof actionCommands>
>()("@recount/runtime-server/integration/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      return IntegrationOperations.of({
        "integration/ConnectIntegration": makeWorkspaceActionOperation(
          actionCommands.ConnectIntegrationCommand,
          workspaceActor,
          {
            prepare: ({ credentials }) =>
              Effect.scoped(
                Effect.gen(function* () {
                  const connectorApi = yield* connectors.open(credentials);

                  yield* connectorApi.getExternalScopeId;
                })
              ),
            apply: Effect.fnUntraced(function* ({
              integrationId,
              credentials,
            }) {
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
            }),
          }
        ),
        "integration/DisconnectIntegration": makeWorkspaceActionOperation(
          actionCommands.DisconnectIntegrationCommand,
          workspaceActor,
          {
            apply: Effect.fnUntraced(function* ({ integrationId }) {
              const integration =
                yield* integrationRepository.getById(integrationId);

              yield* integrationRepository.delete(integration);
            }),
          }
        ),
      });
    })
  );
}
