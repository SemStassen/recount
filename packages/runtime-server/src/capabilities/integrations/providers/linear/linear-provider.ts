import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalProject } from "../provider.ts";
import { LinearApiClient } from "./linear-api-client.ts";

export class LinearProvider extends Context.Service<
  LinearProvider,
  ProviderShape
>()("@recount/runtime-server/integrations/LinearProvider") {
  static readonly layer = Layer.effect(
    LinearProvider,
    Effect.gen(function* () {
      const linearApiClient = yield* LinearApiClient;

      return LinearProvider.of((credentials) => {
        const linear = linearApiClient(credentials);

        const getExternalScopeId = Effect.gen(function* () {
          const organization = yield* linear.use(
            async (client) => await client.organization
          );

          return ExternalScopeId.make(organization.id);
        }).pipe(Effect.withSpan("LinearProvider.getExternalScopeId"));

        const listProjects = Effect.gen(function* () {
          const projects = yield* linear.use(async (client) => {
            const projectConnection = await client.projects({
              includeArchived: false,
            });

            while (projectConnection.pageInfo.hasNextPage) {
              // eslint-disable-next-line no-await-in-loop -- Cursor pagination depends on the preceding response.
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
        }).pipe(Effect.withSpan("LinearProvider.listProjects"));

        return {
          getExternalScopeId,
          readExternalRecords: Effect.all(
            {
              externalScopeId: getExternalScopeId,
              clients: Effect.succeed([]),
              projects: listProjects,
            },
            { concurrency: "unbounded" }
          ).pipe(Effect.withSpan("LinearProvider.readExternalRecords")),
        };
      });
    })
  );
}
