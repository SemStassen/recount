import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalProject, ProviderError } from "../provider.ts";
import { LinearApiClient } from "./linear-api-client.ts";

/** Adapts Linear's API client to Recount's provider contract. */
export class LinearProvider extends Context.Service<
  LinearProvider,
  ProviderShape
>()("@recount/integrations/LinearProvider") {
  static readonly layer = Layer.effect(
    LinearProvider,
    Effect.gen(function* () {
      const linearApiClient = yield* LinearApiClient;

      return LinearProvider.of({
        getExternalScopeId: Effect.fn("LinearProvider.getExternalScopeId")(
          function* (credentials) {
            const organization = yield* linearApiClient(credentials).use(
              async (client) => await client.organization
            );

            return ExternalScopeId.make(organization.id);
          }
        ),
        listClients: () => Effect.succeed([]),
        listProjects: Effect.fn("LinearProvider.listProjects")(
          function* (credentials) {
            const projects = yield* linearApiClient(credentials).use(
              async (client) => {
                const projectConnection = await client.projects({
                  includeArchived: false,
                });

                while (projectConnection.pageInfo.hasNextPage) {
                  // Cursor pagination depends on the preceding response.
                  // eslint-disable-next-line no-await-in-loop
                  await projectConnection.fetchNext();
                }

                return projectConnection.nodes.map(
                  ({ id, name, color, description }) => ({
                    id,
                    name,
                    color,
                    summary: description,
                    clientId: null,
                  })
                );
              }
            );

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects
            ).pipe(
              Effect.mapError(
                (cause) => new ProviderError({ provider: "linear", cause })
              )
            );
          }
        ),
      });
    })
  );
}
