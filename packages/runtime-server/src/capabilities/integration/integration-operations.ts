import type { ConnectIntegrationCommand } from "@recount/domain/integration";
import * as actionCommands from "@recount/domain/integration/action-commands";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  CommandOperations<typeof actionCommands, WorkspaceTransactionError>
>()("@recount/runtime-server/integration/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceTransaction = yield* WorkspaceTransaction;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      const storeIntegration = Effect.fnUntraced(function* ({
        integrationId,
        credentials,
      }: ConnectIntegrationCommand) {
        const integration = yield* integrationRepository.insertIntegration(
          Integration.make({
            id: integrationId,
            provider: credentials.provider,
            createdByWorkspaceMemberId: workspaceActor.workspaceMemberId,
          })
        );

        yield* integrationRepository.insertCredentials({
          integrationId: integration.id,
          credentials,
        });

        return integration;
      }, workspaceTransaction.withTransaction);

      return IntegrationOperations.of({
        "integration/ConnectIntegration": makeCommandOperation(
          actionCommands.ConnectIntegrationCommand,
          workspaceActor,
          Effect.fnUntraced(function* (command) {
            yield* Effect.scoped(
              Effect.gen(function* () {
                const connectorApi = yield* connectors.open(
                  command.credentials
                );

                yield* connectorApi.getExternalScopeId;
              })
            );

            return yield* storeIntegration(command);
          })
        ),
        "integration/DisconnectIntegration": makeCommandOperation(
          actionCommands.DisconnectIntegrationCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ integrationId }) {
            const integration =
              yield* integrationRepository.getById(integrationId);

            yield* integrationRepository.delete(integration);
          }, workspaceTransaction.withTransaction)
        ),
      });
    })
  );
}
