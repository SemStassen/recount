import { Database, projectBudgetsTable } from "@recount/db";
import { ProjectBudgetRepository } from "@recount/domain/budget/ports";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { ProjectBudgetRow } from "./project-budget-row.ts";

export const projectBudgetRepositoryPgLayer = Layer.effect(
  ProjectBudgetRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const upsertProjectBudget = SqlSchema.findOne({
      Request: ProjectBudgetRow,
      Result: ProjectBudgetRow,
      execute: (row) =>
        database.drizzle
          .insert(projectBudgetsTable)
          .values({ ...row, workspaceId: workspaceActor.workspaceId })
          .onConflictDoUpdate({
            target: projectBudgetsTable.projectId,
            set: row,
          })
          .returning()
          .execute(),
    });

    const deleteProjectBudget = SqlSchema.void({
      Request: ProjectId,
      execute: (projectId) =>
        database.drizzle
          .delete(projectBudgetsTable)
          .where(
            and(
              eq(projectBudgetsTable.workspaceId, workspaceActor.workspaceId),
              eq(projectBudgetsTable.projectId, projectId)
            )
          )
          .execute(),
    });

    return ProjectBudgetRepository.of({
      upsert: Effect.fn("ProjectBudgetRepository.upsert")(
        function* (projectId, budget) {
          return yield* upsertProjectBudget({ projectId, budget }).pipe(
            Effect.map((row) => row.budget),
            Effect.orDie
          );
        }
      ),
      delete: Effect.fn("ProjectBudgetRepository.delete")(
        function* (projectId) {
          return yield* deleteProjectBudget(projectId).pipe(Effect.orDie);
        }
      ),
    });
  })
);
