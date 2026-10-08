import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalProjectCatalog, ProviderError } from "../provider.ts";
import { LinearApiClient } from "./linear-api-client.ts";
import type { LinearCredentials } from "./linear-credentials.ts";

/** Adapts Linear's API client to Recount's provider contract. */
export class LinearProvider extends Context.Service<
  LinearProvider,
  ProviderShape<LinearCredentials>
>()("@recount/integrations/LinearProvider") {
  static readonly layer = Layer.effect(
    LinearProvider,
    Effect.gen(function* () {
      const linearApiClient = yield* LinearApiClient;

      return LinearProvider.of({
        validateCredentials: Effect.fn("LinearProvider.validateCredentials")(
          function* (credentials) {
            yield* linearApiClient(credentials).use(async (client) => {
              const _viewer = await client.viewer;
            });
          }
        ),
        listProjects: Effect.fn("LinearProvider.listProjects")(
          function* (credentials) {
            const response = yield* linearApiClient(credentials).use(
              async (client) => {
                const organization = await client.organization;

                const projectConnection = await client.projects({
                  includeArchived: false,
                });

                while (projectConnection.pageInfo.hasNextPage) {
                  // Cursor pagination depends on the preceding response.
                  // eslint-disable-next-line no-await-in-loop
                  await projectConnection.fetchNext();
                }

                return {
                  externalScopeId: organization.id,
                  projects: projectConnection.nodes.map(
                    ({ id, name, color, description }) => ({
                      id,
                      name,
                      color,
                      summary: description,
                    })
                  ),
                };
              }
            );

            return yield* Schema.decodeUnknownEffect(ExternalProjectCatalog)(
              response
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
