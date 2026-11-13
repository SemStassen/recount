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
            getExternalScopeId: Effect.gen(function* () {
              const organizationId = yield* linear.getOrganizationId;

              return ExternalScopeId.make(organizationId);
            }).pipe(Effect.withSpan("LinearConnector.getExternalScopeId")),
            listClients: Effect.succeed([]),
            listProjects: Effect.gen(function* () {
              const projects = yield* linear.listActiveProjects;

              return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
                projects.map((project) => ({
                  externalId: project.id,
                  name: project.name,
                  color: project.color,
                  summary: project.description,
                  externalClientId: null,
                }))
              ).pipe(Effect.orDie);
            }).pipe(Effect.withSpan("LinearConnector.listProjects")),
          });
        },
      });
    })
  );
}
