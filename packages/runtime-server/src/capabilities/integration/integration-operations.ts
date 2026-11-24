import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "@recount/domain/integration";
import {
  AuthorizationError,
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { WorkspaceActorVerifier } from "@recount/sync/server";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";

import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";

interface IntegrationOperationsShape {
  readonly connect: CommandOperation<
    typeof ConnectIntegrationCommand,
    Integration
  >;
  readonly disconnect: CommandOperation<
    typeof DisconnectIntegrationCommand,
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
      const workspaceActorVerifier = yield* WorkspaceActorVerifier;
      const transaction = yield* Transaction;
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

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

            return yield* withTransaction(
              Effect.gen(function* () {
                const verifiedActor =
                  yield* workspaceActorVerifier.verifyActiveActor.pipe(
                    Effect.mapError(() => new AuthorizationError())
                  );

                yield* ConnectIntegrationCommand.access.authorize(
                  verifiedActor
                );

                const integration =
                  yield* integrationRepository.insertIntegration(
                    Integration.make({
                      id: integrationId,
                      provider: credentials.provider,
                      createdByWorkspaceMemberId:
                        verifiedActor.workspaceMemberId,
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
            const verifiedActor =
              yield* workspaceActorVerifier.verifyActiveActor.pipe(
                Effect.mapError(() => new AuthorizationError())
              );

            yield* DisconnectIntegrationCommand.access.authorize(verifiedActor);

            const integration =
              yield* integrationRepository.getById(integrationId);

            yield* integrationRepository.delete(integration);
          }, withTransaction)
        ),
      });
    })
  );
}
