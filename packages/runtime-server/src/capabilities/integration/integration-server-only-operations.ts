import * as serverOnlyCommands from "@recount/domain/integration/server-only-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import { makeWorkspaceServerOnlyOperation } from "#command/workspace-server-only-operation";
import type { WorkspaceServerOnlyOperationsOf } from "#command/workspace-server-only-operation";

import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

export class IntegrationServerOnlyOperations extends Context.Service<
  IntegrationServerOnlyOperations,
  WorkspaceServerOnlyOperationsOf<typeof serverOnlyCommands>
>()("@recount/runtime-server/integration/IntegrationServerOnlyOperations") {
  static readonly layer = Layer.effect(
    IntegrationServerOnlyOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      return IntegrationServerOnlyOperations.of({
        "integration/ConnectIntegration":
          yield* makeWorkspaceServerOnlyOperation(
            serverOnlyCommands.ConnectIntegrationCommand,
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
          yield* makeWorkspaceServerOnlyOperation(
            serverOnlyCommands.DisconnectIntegrationCommand,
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
