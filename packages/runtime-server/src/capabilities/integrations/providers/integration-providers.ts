import type { IntegrationProvider } from "@recount/domain/integrations";
import { Context, Effect, Layer } from "effect";

import { EarlyProvider } from "./early/early-provider.ts";
import { FloatProvider } from "./float/float-provider.ts";
import { HarvestProvider } from "./harvest/harvest-provider.ts";
import { LinearProvider } from "./linear/linear-provider.ts";
import type { ProviderShape } from "./provider.ts";

interface IntegrationProvidersShape {
  readonly get: (provider: IntegrationProvider) => ProviderShape;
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

      const providers = {
        linear: linearProvider,
        float: floatProvider,
        early: earlyProvider,
        harvest: harvestProvider,
      } satisfies Record<IntegrationProvider, ProviderShape>;

      return IntegrationProviders.of({
        get: (provider) => providers[provider],
      });
    })
  );
}
