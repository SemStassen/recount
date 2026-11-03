import { Context, Effect, Layer } from "effect";

import { EarlyProvider } from "./early/early-provider.ts";
import { FloatProvider } from "./float/float-provider.ts";
import { HarvestProvider } from "./harvest/harvest-provider.ts";
import { LinearProvider } from "./linear/linear-provider.ts";
import { ProviderCredentials } from "./provider-credentials.ts";
import type { ProviderApi } from "./provider.ts";

interface IntegrationProvidersShape {
  /** Opens the API of the provider that the credentials belong to. */
  readonly open: (credentials: ProviderCredentials) => ProviderApi;
}

export class IntegrationProviders extends Context.Service<
  IntegrationProviders,
  IntegrationProvidersShape
>()("@recount/runtime-server/integrations/IntegrationProviders") {
  static readonly layer = Layer.effect(
    IntegrationProviders,
    Effect.gen(function* () {
      const linearProvider = yield* LinearProvider;
      const floatProvider = yield* FloatProvider;
      const earlyProvider = yield* EarlyProvider;
      const harvestProvider = yield* HarvestProvider;

      return IntegrationProviders.of({
        open: ProviderCredentials.match({
          linear: linearProvider,
          float: floatProvider,
          early: earlyProvider,
          harvest: harvestProvider,
        }),
      });
    })
  );
}
