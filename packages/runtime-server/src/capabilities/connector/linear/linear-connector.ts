import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ConnectorShape } from "../connector.ts";
import { ExternalProject } from "../connector.ts";
import { LinearApiClient } from "./linear-api-client.ts";

export class LinearConnector extends Context.Service<
  LinearConnector,
  ConnectorShape<"linear">
>()("@recount/runtime-server/connector/LinearConnector") {
  static readonly layer = Layer.effect(
    LinearConnector,
    Effect.gen(function* () {
      const linearApiClient = yield* LinearApiClient;

      return LinearConnector.of({
        open: (credentials) => {
          const linear = linearApiClient(credentials);

          return Effect.succeed({
            getExternalScopeId: linear.getOrganization.pipe(
              Effect.map(({ id }) => ExternalScopeId.make(id)),
              Effect.withSpan("LinearConnector.getExternalScopeId")
            ),
            listClients: Effect.succeed([]),
            listProjects: linear.listActiveProjects.pipe(
              Effect.flatMap((projects) =>
                Schema.decodeEffect(Schema.Array(ExternalProject))(
                  projects.map(({ id, name, color, description }) => ({
                    externalId: id,
                    name,
                    color,
                    summary: description,
                    externalClientId: null,
                  }))
                ).pipe(Effect.orDie)
              ),
              Effect.withSpan("LinearConnector.listProjects")
            ),
          });
        },
      });
    })
  );
}
