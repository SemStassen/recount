import { ExternalScopeId } from "@recount/kernel";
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

      return FloatProvider.of((credentials) => {
        const float = floatApiClient(credentials);

        return {
          getExternalScopeId: Effect.gen(function* () {
            yield* float.listClients;

            // Float's API exposes no account ID. Its IDs are unique across
            // Float accounts, so all Float records share one scope.
            return ExternalScopeId.make("float");
          }).pipe(Effect.withSpan("FloatProvider.getExternalScopeId")),
          listClients: Effect.gen(function* () {
            const clients = yield* float.listClients;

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
          }).pipe(Effect.withSpan("FloatProvider.listClients")),
          listProjects: Effect.gen(function* () {
            const projects = yield* float.listActiveProjects;

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects.map((project) => ({
                id: String(project.project_id),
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
            ).pipe(
              Effect.mapError(
                (cause) => new ProviderError({ provider: "float", cause })
              )
            );
          }).pipe(Effect.withSpan("FloatProvider.listProjects")),
        };
      });
    })
  );
}
