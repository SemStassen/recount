import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Predicate, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject } from "../provider.ts";
import { FloatApiClient } from "./float-api-client.ts";

export class FloatProvider extends Context.Service<
  FloatProvider,
  ProviderShape<"float">
>()("@recount/runtime-server/integrations/FloatProvider") {
  static readonly layer = Layer.effect(
    FloatProvider,
    Effect.gen(function* () {
      const floatApiClient = yield* FloatApiClient;

      return FloatProvider.of((credentials) => {
        const float = floatApiClient(credentials);

        return Effect.succeed({
          listWorkspaces: Effect.gen(function* () {
            yield* float.listClients;

            // A Float key reaches one Float account, and the API exposes no
            // account ID or name. Float IDs are unique across accounts, so all
            // Float records share one scope.
            return [
              { externalScopeId: ExternalScopeId.make("float"), name: "Float" },
            ];
          }).pipe(Effect.withSpan("FloatProvider.listWorkspaces")),
          listClients: Effect.fn("FloatProvider.listClients")(function* () {
            const clients = yield* float.listClients;

            return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
              clients.map((client) => ({
                externalId: String(client.client_id),
                name: client.name,
              }))
            ).pipe(Effect.orDie);
          }),
          listProjects: Effect.fn("FloatProvider.listProjects")(function* () {
            const projects = yield* float.listActiveProjects;

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects.map((project) => ({
                externalId: String(project.project_id),
                name: project.name,
                // Float sends hex colors without the leading `#`.
                color: Predicate.isNullish(project.color)
                  ? null
                  : `#${project.color}`,
                summary: project.notes ?? null,
                externalClientId: Predicate.isNullish(project.client_id)
                  ? null
                  : String(project.client_id),
              }))
            ).pipe(Effect.orDie);
          }),
        });
      });
    })
  );
}
