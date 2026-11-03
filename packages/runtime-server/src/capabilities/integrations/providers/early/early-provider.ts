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

      return EarlyProvider.of(
        Effect.fn("EarlyProvider.open")(function* (credentials) {
          // Opening signs in, which checks the credentials.
          const early = yield* earlyApiClient(credentials);

          return {
            // An Early key pair reaches one Early account, and the API exposes
            // no account ID or name. Early IDs are unique across accounts, so
            // all Early records share one scope.
            listWorkspaces: Effect.succeed([
              { externalScopeId: ExternalScopeId.make("early"), name: "Early" },
            ]),
            // Early has no clients.
            listClients: () => Effect.succeed([]),
            listProjects: Effect.fn("EarlyProvider.listProjects")(function* () {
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
            }),
          };
        })
      );
    })
  );
}
