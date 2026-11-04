import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ConnectorShape } from "../connector.ts";
import { ExternalProject } from "../connector.ts";
import { EarlyApiClient } from "./early-api-client.ts";

export class EarlyConnector extends Context.Service<
  EarlyConnector,
  ConnectorShape<"early">
>()("@recount/runtime-server/connector/EarlyConnector") {
  static readonly layer = Layer.effect(
    EarlyConnector,
    Effect.gen(function* () {
      const earlyApiClient = yield* EarlyApiClient;

      return EarlyConnector.of({
        open: Effect.fn("EarlyConnector.open")(function* (credentials) {
          // Opening signs in, which checks the credentials.
          const early = yield* earlyApiClient(credentials);

          return {
            // Early IDs are unique across Early accounts, so all Early records
            // share one external scope.
            getExternalScopeId: Effect.succeed(ExternalScopeId.make("early")),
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
            }).pipe(Effect.withSpan("EarlyConnector.listProjects")),
          };
        }),
      });
    })
  );
}
