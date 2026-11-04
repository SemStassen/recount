import { Database, projectIntegrationsTable } from "@recount/db";
import { ProjectIntegration } from "@recount/domain/connections";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

interface ProjectIntegrationRepositoryShape {
  readonly insert: (
    projectIntegration: ProjectIntegration
  ) => Effect.Effect<ProjectIntegration>;
}

export class ProjectIntegrationRepository extends Context.Service<
  ProjectIntegrationRepository,
  ProjectIntegrationRepositoryShape
>()("@recount/runtime-server/connections/ProjectIntegrationRepository") {
  static readonly layer = Layer.effect(
    ProjectIntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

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
