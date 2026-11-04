import { Context, Effect, Layer } from "effect";

import type { ListExternalScopes, OpenConnector } from "./connector.ts";
import { EarlyConnector } from "./early/early-connector.ts";
import { FloatConnector } from "./float/float-connector.ts";
import { HarvestConnector } from "./harvest/harvest-connector.ts";
import { LinearConnector } from "./linear/linear-connector.ts";
import {
  ProviderCredentials,
  ExternalScopeListCredentials,
} from "./provider-credentials.ts";
import { TogglConnector } from "./toggl/toggl-connector.ts";

interface ConnectorsShape {
  /** Opens the API of the provider that the credentials belong to. */
  readonly open: OpenConnector<ProviderCredentials["provider"]>;
  readonly listExternalScopes: ListExternalScopes<
    ExternalScopeListCredentials["provider"]
  >;
}

export class Connectors extends Context.Service<Connectors, ConnectorsShape>()(
  "@recount/runtime-server/connector/Connectors"
) {
  static readonly layer = Layer.effect(
    Connectors,
    Effect.gen(function* () {
      const linearConnector = yield* LinearConnector;
      const floatConnector = yield* FloatConnector;
      const earlyConnector = yield* EarlyConnector;
      const togglConnector = yield* TogglConnector;
      const harvestConnector = yield* HarvestConnector;

      return Connectors.of({
        open: ProviderCredentials.match({
          linear: linearConnector.open,
          float: floatConnector.open,
          early: earlyConnector.open,
          toggl: togglConnector.open,
          harvest: harvestConnector.open,
        }),
        listExternalScopes: ExternalScopeListCredentials.match({
          toggl: togglConnector.listExternalScopes,
          harvest: harvestConnector.listExternalScopes,
        }),
      });
    })
  );
}
