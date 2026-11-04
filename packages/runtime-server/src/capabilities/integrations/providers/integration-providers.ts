import { Context, Effect, Layer } from "effect";

import { EarlyProvider } from "./early/early-provider.ts";
import { FloatProvider } from "./float/float-provider.ts";
import { HarvestProvider } from "./harvest/harvest-provider.ts";
import { LinearProvider } from "./linear/linear-provider.ts";
import {
  ProviderCredentials,
  ExternalScopeListCredentials,
} from "./provider-credentials.ts";
import type { ListExternalScopes, OpenProvider } from "./provider.ts";
import { TogglProvider } from "./toggl/toggl-provider.ts";

interface IntegrationProvidersShape {
  /** Opens the API of the provider that the credentials belong to. */
  readonly open: OpenProvider<ProviderCredentials["provider"]>;
  readonly listExternalScopes: ListExternalScopes<
    ExternalScopeListCredentials["provider"]
  >;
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
      const togglProvider = yield* TogglProvider;
      const harvestProvider = yield* HarvestProvider;

      return IntegrationProviders.of({
        open: ProviderCredentials.match({
          linear: linearProvider.open,
          float: floatProvider.open,
          early: earlyProvider.open,
          toggl: togglProvider.open,
          harvest: harvestProvider.open,
        }),
        listExternalScopes: ExternalScopeListCredentials.match({
          toggl: togglProvider.listExternalScopes,
          harvest: harvestProvider.listExternalScopes,
        }),
      });
    })
  );
}
