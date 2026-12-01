import { Database, projectLinksTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { ProjectLink } from "./project-link.ts";

interface ProjectLinkRepositoryShape {
  readonly insert: (projectLink: ProjectLink) => Effect.Effect<ProjectLink>;
}

export class ProjectLinkRepository extends Context.Service<
  ProjectLinkRepository,
  ProjectLinkRepositoryShape
>()("@recount/runtime-server/connector/ProjectLinkRepository") {
  static readonly layer = Layer.effect(
    ProjectLinkRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insertProjectLink = SqlSchema.findOne({
        Request: ProjectLink,
        Result: ProjectLink,
        execute: (projectLink) =>
          database.drizzle
            .insert(projectLinksTable)
            .values({
              ...projectLink,
              workspaceId: workspaceActor.workspaceId,
            })
            .returning()
            .execute(),
      });

      return ProjectLinkRepository.of({
        insert: Effect.fn("ProjectLinkRepository.insert")(
          function* (projectLink) {
            return yield* insertProjectLink(projectLink).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
