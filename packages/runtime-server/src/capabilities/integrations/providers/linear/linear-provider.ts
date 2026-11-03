import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalProject } from "../provider.ts";
import { LinearApiClient } from "./linear-api-client.ts";

export class LinearProvider extends Context.Service<
  LinearProvider,
  ProviderShape<"linear">
>()("@recount/runtime-server/integrations/LinearProvider") {
  static readonly layer = Layer.effect(
    LinearProvider,
    Effect.gen(function* () {
      const linearApiClient = yield* LinearApiClient;

      return LinearProvider.of((credentials) => {
        const linear = linearApiClient(credentials);

        return Effect.succeed({
          // A Linear API key belongs to one Linear organization.
          listWorkspaces: Effect.gen(function* () {
            const organization = yield* linear.use(
              async (client) => await client.organization
            );

            return [
              {
                externalScopeId: ExternalScopeId.make(organization.id),
                name: organization.name,
              },
            ];
          }).pipe(Effect.withSpan("LinearProvider.listWorkspaces")),
          listClients: () => Effect.succeed([]),
          listProjects: Effect.fn("LinearProvider.listProjects")(function* () {
            const projects = yield* linear.use(async (client) => {
              const projectConnection = await client.projects({
                includeArchived: false,
              });

              // @see https://linear.app/developers/pagination
              while (projectConnection.pageInfo.hasNextPage) {
                // oxlint-disable-next-line eslint/no-await-in-loop -- Cursor pagination depends on the preceding response.
                await projectConnection.fetchNext();
              }

              return projectConnection.nodes.map(
                ({ id, name, color, description }) => ({
                  externalId: id,
                  name,
                  color,
                  summary: description,
                  externalClientId: null,
                })
              );
            });

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects
            ).pipe(Effect.orDie);
          }),
        });
      });
    })
  );
}
