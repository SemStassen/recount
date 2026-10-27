import { HexColor } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalProjectCatalog, ProviderError } from "../provider.ts";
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
        validateCredentials: Effect.fn("FloatProvider.validateCredentials")(
          function* (credentials) {
            yield* floatApiClient(credentials).listAll("/clients", FloatClient);
          }
        ),
        listProjects: Effect.fn("FloatProvider.listProjects")(
          function* (credentials) {
            const floatApi = floatApiClient(credentials);

            const [clients, projects] = yield* Effect.all(
              [
                floatApi.listAll("/clients", FloatClient),
                floatApi.listAll("/projects", FloatProject),
              ],
              { concurrency: "unbounded" }
            );

            const clientNames = new Map(
              clients.map((client) => [client.client_id, client.name])
            );

            return yield* Schema.decodeEffect(ExternalProjectCatalog)({
              // Float's API exposes no account ID. Its project IDs are unique
              // across Float accounts, so all Float projects share one scope.
              externalScopeId: "float",
              projects: projects
                .filter((project) => project.active !== 0)
                .map((project) => ({
                  id: String(project.project_id),
                  name: project.name,
                  color: toHexColor(project.color),
                  summary: project.notes ?? "",
                  clientName:
                    project.client_id === undefined ||
                    project.client_id === null
                      ? null
                      : (clientNames.get(project.client_id) ?? null),
                })),
            }).pipe(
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
