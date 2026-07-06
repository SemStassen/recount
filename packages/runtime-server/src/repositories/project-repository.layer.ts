import { RepositoryError, ProjectId, WorkspaceId } from "@recount/core";
import { Project, ProjectRepository } from "@recount/project";
import {
  createInsertSchema,
  createSelectSchema,
} from "drizzle-orm/effect-schema";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { projectsTable } from "#/db/schema/index.ts";
import { Database } from "#db/client.ts";

const ProjectSelect = createSelectSchema(projectsTable, {
  id: ProjectId,
  workspaceId: WorkspaceId,
});
const ProjectInsert = createInsertSchema(projectsTable);

const projectFromSelect = (projectSelect: typeof ProjectSelect.Type) =>
  Project.entity.makeEffect(projectSelect);

export const projectRepositoryLayer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const db = yield* Database;

    const insertProjects = SqlSchema.findAll({
      Request: Schema.Array(ProjectInsert),
      Result: ProjectSelect,
      execute: (data) =>
        db.drizzle
          .insert(projectsTable)
          .values([...data])
          .returning(),
    });

    return ProjectRepository.of({
      insertMany: Effect.fn("projectRepository.insertMany")(
        function* (params) {
          return yield* insertProjects(
            params.projects.map((p) => ({
              ...p,
              workspaceId: params.workspaceId,
            }))
          ).pipe(Effect.flatMap(Effect.forEach(projectFromSelect)));
        },
        Effect.mapError((e) => new RepositoryError({ cause: e }))
      ),
    });
  })
);
