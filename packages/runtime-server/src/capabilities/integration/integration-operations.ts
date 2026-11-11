import { makeCommandOperation } from "@recount/kernel";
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
      const integrationRepository = yield* IntegrationRepository;
      const connectors = yield* Connectors;

      return IntegrationOperations.of({
        create: yield* makeCommandOperation(CreateIntegrationCommand, {
          before: Effect.fn("IntegrationOperations.create.checkCredentials")(
            function* ({ input: { credentials } }) {
              const connectorApi = yield* connectors.open(credentials);

              yield* connectorApi.getExternalScopeId;
            },
            Effect.scoped
          ),
          run: Effect.fn("IntegrationOperations.create")(function* ({
            input: { id, credentials },
          }) {
            const integration = yield* integrationRepository.insertIntegration(
              Integration.make({ id, provider: credentials.provider })
            );

            yield* integrationRepository.insertCredentials({
              integrationId: integration.id,
              credentials,
            });

            return integration;
          }),
        }),
        delete: yield* makeCommandOperation(DeleteIntegrationCommand, {
          run: Effect.fn("IntegrationOperations.delete")(function* ({
            input: { id },
          }) {
            const integration = yield* integrationRepository.getById(id);

            yield* integrationRepository.delete(integration);
          }),
        }),
      });
    })
  );
}
