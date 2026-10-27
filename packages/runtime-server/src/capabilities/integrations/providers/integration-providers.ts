import type { IntegrationProvider } from "@recount/domain/integrations";
import { Context, Effect, Layer } from "effect";

import type { ApiKeyCredentials } from "./api-key-credentials.ts";
import { FloatProvider } from "./float/float-provider.ts";
import { LinearProvider } from "./linear/linear-provider.ts";
import type {
  ExternalRecords,
  ProviderError,
  ProviderShape,
} from "./provider.ts";

interface IntegrationProvidersShape {
  readonly get: (provider: IntegrationProvider) => ProviderShape;
  readonly read: (
    provider: IntegrationProvider,
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ExternalRecords, ProviderError>;
}

export class IntegrationProviders extends Context.Service<
  IntegrationProviders,
  IntegrationProvidersShape
>()("@recount/integrations/IntegrationProviders") {
  static readonly layer = Layer.effect(
    IntegrationProviders,
    Effect.gen(function* () {
      const linearProvider = yield* LinearProvider;
      const floatProvider = yield* FloatProvider;

      const providers = {
        linear: linearProvider,
        float: floatProvider,
      } satisfies Record<IntegrationProvider, ProviderShape>;

      return IntegrationProviders.of({
        get: (provider) => providers[provider],
        read: Effect.fn("IntegrationProviders.read")(
          function* (provider, credentials) {
            const integrationProvider = providers[provider](credentials);

            return yield* Effect.all(
              {
                externalScopeId: integrationProvider.getExternalScopeId,
                clients: integrationProvider.listClients,
                projects: integrationProvider.listProjects,
              },
              { concurrency: "unbounded" }
            );
          }
        ),
      });
    })
  );
}
