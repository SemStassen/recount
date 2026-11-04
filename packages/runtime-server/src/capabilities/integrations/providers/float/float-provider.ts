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

      return FloatProvider.of({
        open: (credentials) => {
          const float = floatApiClient(credentials);

          return Effect.succeed({
            getExternalScopeId: Effect.gen(function* () {
              yield* float.listClients;

              // Float's API exposes no account ID. Its IDs are unique across
              // Float accounts, so all Float records share one external scope.
              return ExternalScopeId.make("float");
            }).pipe(Effect.withSpan("FloatProvider.getExternalScopeId")),
            listClients: Effect.gen(function* () {
              const clients = yield* float.listClients;

              return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
                clients.map((client) => ({
                  externalId: String(client.client_id),
                  name: client.name,
                }))
              ).pipe(Effect.orDie);
            }).pipe(Effect.withSpan("FloatProvider.listClients")),
            listProjects: Effect.gen(function* () {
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
            }).pipe(Effect.withSpan("FloatProvider.listProjects")),
          });
        },
      });
    })
  );
}
