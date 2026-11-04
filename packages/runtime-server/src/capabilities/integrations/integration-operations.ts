import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { IntegrationProviders } from "#capabilities/connections";
import type { ProviderCredentialsRejectedError } from "#capabilities/connections";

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
  ) => Effect.Effect<Integration, ProviderCredentialsRejectedError>;
  deleteIntegration: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<void, IntegrationNotFoundError>;
}

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  IntegrationOperationsShape
>()("@recount/runtime-server/integrations/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const integrationRepository = yield* IntegrationRepository;
      const integrationProviders = yield* IntegrationProviders;

      return IntegrationOperations.of({
        createIntegration: Effect.fn("IntegrationOperations.createIntegration")(
          function* ({ id, credentials }) {
            yield* Effect.scoped(
              Effect.gen(function* () {
                const providerApi =
                  yield* integrationProviders.open(credentials);

                yield* providerApi.getExternalScopeId;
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
            const integration = yield* integrationRepository.getById(id);

            yield* integrationRepository.delete(integration);
          },
          transaction.run
        ),
      });
    })
  );
}
