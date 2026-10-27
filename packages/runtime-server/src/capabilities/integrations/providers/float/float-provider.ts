import { ExternalScopeId, HexColor } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject, ProviderError } from "../provider.ts";
import { FloatApiClient } from "./float-api-client.ts";

/** Float sends colors as hex without the leading `#`. */
const toHexColor = (color: string | null | undefined) => {
  const hexColor = `#${color?.replace(/^#/u, "") ?? ""}`;

  return Schema.is(HexColor)(hexColor) ? hexColor : null;
};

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
            const projects = yield* floatApiClient(credentials).listProjects;

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects
                .filter((project) => project.active !== 0)
                .map((project) => ({
                  id: String(project.project_id),
                  name: project.name,
                  color: toHexColor(project.color),
                  summary: project.notes ?? "",
                  clientId:
                    project.client_id === undefined ||
                    project.client_id === null
                      ? null
                      : String(project.client_id),
                }))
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
