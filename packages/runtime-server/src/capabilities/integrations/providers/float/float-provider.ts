import { ExternalScopeId, HexColor } from "@recount/kernel";
import { Context, Effect, Layer, Predicate, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject, ProviderError } from "../provider.ts";
import { FloatApiClient } from "./float-api-client.ts";

export class FloatProvider extends Context.Service<
  FloatProvider,
  ProviderShape
>()("@recount/integrations/FloatProvider") {
  static readonly layer = Layer.effect(
    FloatProvider,
    Effect.gen(function* () {
      const floatApiClient = yield* FloatApiClient;

      return FloatProvider.of({
        getExternalScopeId: Effect.fn("FloatProvider.getExternalScopeId")(
          function* (credentials) {
            yield* floatApiClient(credentials).listClients;

            // Float's API exposes no account ID. Its IDs are unique across
            // Float accounts, so all Float records share one scope.
            return ExternalScopeId.make("float");
          }
        ),
        listClients: Effect.fn("FloatProvider.listClients")(
          function* (credentials) {
            const clients = yield* floatApiClient(credentials).listClients;

            return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
              clients.map((client) => ({
                id: String(client.client_id),
                name: client.name,
              }))
            ).pipe(
              Effect.mapError(
                (cause) => new ProviderError({ provider: "float", cause })
              )
            );
          }
        ),
        listProjects: Effect.fn("FloatProvider.listProjects")(
          function* (credentials) {
            const projects =
              yield* floatApiClient(credentials).listActiveProjects;

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects.map((project) => {
                // Float sends hex colors without the leading `#`.
                const color = `#${project.color ?? ""}`;

                return {
                  id: String(project.project_id),
                  name: project.name,
                  color: Schema.is(HexColor)(color) ? color : null,
                  summary: project.notes ?? "",
                  clientId: Predicate.isNullish(project.client_id)
                    ? null
                    : String(project.client_id),
                };
              })
            ).pipe(
              Effect.mapError(
                (cause) => new ProviderError({ provider: "float", cause })
              )
            );
          }
        ),
      });
    })
  );
}
