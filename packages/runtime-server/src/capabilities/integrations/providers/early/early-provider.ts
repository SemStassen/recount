import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalProject } from "../provider.ts";
import { EarlyApiClient } from "./early-api-client.ts";

export class EarlyProvider extends Context.Service<
  EarlyProvider,
  ProviderShape<"early">
>()("@recount/runtime-server/integrations/EarlyProvider") {
  static readonly layer = Layer.effect(
    EarlyProvider,
    Effect.gen(function* () {
      const earlyApiClient = yield* EarlyApiClient;

      return EarlyProvider.of((credentials) => {
        const early = earlyApiClient(credentials);

        return {
          getExternalScopeId: Effect.gen(function* () {
            yield* early.listActiveActivities;

            // Early IDs are unique across Early accounts, so all Early
            // records share one scope.
            return ExternalScopeId.make("early");
          }).pipe(Effect.withSpan("EarlyProvider.getExternalScopeId")),
          // Early has no clients.
          listClients: Effect.succeed([]),
          listProjects: Effect.gen(function* () {
            const activities = yield* early.listActiveActivities;

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              activities.map((activity) => ({
                externalId: activity.id,
                name: activity.name,
                color: activity.color,
                summary: null,
                externalClientId: null,
              }))
            ).pipe(Effect.orDie);
          }).pipe(Effect.withSpan("EarlyProvider.listProjects")),
        };
      });
    })
  );
}
