import { Database, projectIntegrationsTable } from "@recount/db";
import { ProjectIntegration } from "@recount/domain/integrations";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface ProjectIntegrationRepositoryShape {
  readonly listByExternalScope: (externalScope: {
    provider: ProjectIntegration["provider"];
    externalScopeId: ProjectIntegration["externalScopeId"];
  }) => Effect.Effect<Array<ProjectIntegration>>;
  readonly insert: (
    projectIntegration: ProjectIntegration
  ) => Effect.Effect<ProjectIntegration>;
}

export class ProjectIntegrationRepository extends Context.Service<
  ProjectIntegrationRepository,
  ProjectIntegrationRepositoryShape
>()("@recount/runtime-server/integrations/ProjectIntegrationRepository") {
  static readonly layer = Layer.effect(
    ProjectIntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listProjectIntegrationsByExternalScope = SqlSchema.findAll({
        Request: Schema.Struct({
          provider: ProjectIntegration.fields.provider,
          externalScopeId: ProjectIntegration.fields.externalScopeId,
        }),
        Result: ProjectIntegration,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(projectIntegrationsTable)
            .where(
              and(
                eq(
                  projectIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(projectIntegrationsTable.provider, externalScope.provider),
                eq(
                  projectIntegrationsTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      const insertProjectIntegration = SqlSchema.findOne({
        Request: ProjectIntegration,
        Result: ProjectIntegration,
        execute: (projectIntegration) =>
          database.drizzle
            .insert(projectIntegrationsTable)
            .values({
              ...projectIntegration,
              workspaceId: workspaceActor.workspaceId,
            })
            .returning()
            .execute(),
      });

      return ProjectIntegrationRepository.of({
        listByExternalScope: Effect.fn(
          "ProjectIntegrationRepository.listByExternalScope"
        )(function* (externalScope) {
          return yield* listProjectIntegrationsByExternalScope(
            externalScope
          ).pipe(Effect.orDie);
        }),
        insert: Effect.fn("ProjectIntegrationRepository.insert")(
          function* (projectIntegration) {
            return yield* insertProjectIntegration(projectIntegration).pipe(
              Effect.orDie
            );
          }
        ),
      });
    })
  );
}
