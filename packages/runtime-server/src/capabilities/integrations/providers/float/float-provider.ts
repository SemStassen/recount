import { ExternalScopeId, HexColor } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject, ProviderError } from "../provider.ts";
import { FloatApiClient } from "./float-api-client.ts";

const FloatClient = Schema.Struct({
  client_id: Schema.Int,
  name: Schema.String,
});

const FloatProject = Schema.Struct({
  project_id: Schema.Int,
  name: Schema.String,
  client_id: Schema.optional(Schema.NullOr(Schema.Int)),
  color: Schema.optional(Schema.NullOr(Schema.String)),
  notes: Schema.optional(Schema.NullOr(Schema.String)),
  active: Schema.optional(Schema.Int),
});

/** Float sends colors as hex without the leading `#`. */
const toHexColor = (color: string | null | undefined) => {
  const hexColor = `#${color?.replace(/^#/u, "") ?? ""}`;

  return Schema.is(HexColor)(hexColor) ? hexColor : null;
};

/** Adapts Float's REST API to Recount's provider contract. */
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
            yield* floatApiClient(credentials).listAll("/clients", FloatClient);

            // Float's API exposes no account ID. Its IDs are unique across
            // Float accounts, so all Float records share one scope.
            return ExternalScopeId.make("float");
          }
        ),
        listClients: Effect.fn("FloatProvider.listClients")(
          function* (credentials) {
            const clients = yield* floatApiClient(credentials).listAll(
              "/clients",
              FloatClient
            );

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
            const projects = yield* floatApiClient(credentials).listAll(
              "/projects",
              FloatProject
            );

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
