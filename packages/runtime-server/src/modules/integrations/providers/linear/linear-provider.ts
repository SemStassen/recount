import { Context, Effect, Layer } from "effect";

import type { ProviderShape } from "../provider.ts";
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
            const projects = yield* linearApiClient(credentials).use(
              async (client) => {
                const projectConnection = await client.projects();

                return projectConnection.nodes.map(({ id, name, color }) => ({
                  id,
                  name,
                  color,
                }));
              }
            );

            return projects;
          }
        ),
      });
    })
  );
}
