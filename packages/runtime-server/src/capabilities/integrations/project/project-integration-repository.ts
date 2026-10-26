import { Database, projectIntegrationsTable } from "@recount/db";
import { ProjectIntegration } from "@recount/domain/integrations";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface ProjectIntegrationRepositoryShape {
  readonly listByScope: (scope: {
    provider: ProjectIntegration["provider"];
    externalScopeId: ProjectIntegration["externalScopeId"];
  }) => Effect.Effect<Array<ProjectIntegration>>;
  readonly insert: (
    projectIntegration: ProjectIntegration
  ) => Effect.Effect<ProjectIntegration>;
}

/** Private persistence for server-side imports. It does not own Project behavior. */
export class ProjectIntegrationRepository extends Context.Service<
  ProjectIntegrationRepository,
  ProjectIntegrationRepositoryShape
>()("@recount/integrations/ProjectIntegrationRepository") {
  static readonly layer = Layer.effect(
    ProjectIntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listProjectIntegrationsByScope = SqlSchema.findAll({
        Request: Schema.Struct({
          provider: ProjectIntegration.fields.provider,
          externalScopeId: ProjectIntegration.fields.externalScopeId,
        }),
        Result: ProjectIntegration,
        execute: (scope) =>
          database.drizzle
            .select()
            .from(projectIntegrationsTable)
            .where(
              and(
                eq(
                  projectIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(projectIntegrationsTable.provider, scope.provider),
                eq(
                  projectIntegrationsTable.externalScopeId,
                  scope.externalScopeId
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
        listByScope: Effect.fn("ProjectIntegrationRepository.listByScope")(
          function* (scope) {
            return yield* listProjectIntegrationsByScope(scope).pipe(
              Effect.orDie
            );
          }
        ),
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
