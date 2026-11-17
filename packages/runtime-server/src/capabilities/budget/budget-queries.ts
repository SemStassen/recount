import {
  Database,
  projectBudgetsTable,
  projectsTable,
  timeEntriesTable,
} from "@recount/db";
import { makeProjectBurns } from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import {
  ClientId,
  ProjectId,
  requirePermission,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { timeEntryDurationMillis } from "#capabilities/time-entry/adapters";

import { ProjectBudgetRow } from "./project-budget-row.ts";

const ProjectRow = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
});

const ProjectEntryTimeRow = Schema.Struct({
  projectId: ProjectId,
  entryDuration: Schema.DurationFromMillis,
  entryCount: Schema.Int,
});

interface BudgetQueriesShape {
  readonly listProjectBurns: Effect.Effect<
    ReadonlyArray<ProjectBurn>,
    AuthorizationError
  >;
}

export class BudgetQueries extends Context.Service<
  BudgetQueries,
  BudgetQueriesShape
>()("@recount/runtime-server/budget/BudgetQueries") {
  static readonly layer = Layer.effect(
    BudgetQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const billingQueries = yield* BillingQueries;
      const workspaceActor = yield* WorkspaceActor;

      const listProjects = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectRow,
        execute: () =>
          database.drizzle
            .select({ id: projectsTable.id, clientId: projectsTable.clientId })
            .from(projectsTable)
            .where(eq(projectsTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      const listProjectBudgets = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectBudgetRow,
        execute: () =>
          database.drizzle
            .select()
            .from(projectBudgetsTable)
            .where(
              eq(projectBudgetsTable.workspaceId, workspaceActor.workspaceId)
            )
            .execute(),
      });

      const listProjectTime = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectEntryTimeRow,
        execute: () =>
          database.drizzle
            .select({
              projectId: timeEntriesTable.projectId,
              entryDuration: timeEntryDurationMillis,
              entryCount: sql<number>`count(*)::int`,
            })
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                isNotNull(timeEntriesTable.projectId)
              )
            )
            // One row per Project and duration, so each Time Entry can round alone.
            .groupBy(timeEntriesTable.projectId, timeEntryDurationMillis)
            .execute(),
      });

      return BudgetQueries.of({
        listProjectBurns: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings, hourlyRates } = yield* billingQueries.get;

          const [projects, projectTime, projectBudgets] = yield* Effect.all(
            [listProjects(), listProjectTime(), listProjectBudgets()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return makeProjectBurns({
            currency: settings.currency,
            hourlyRates,
            projects,
            projectBudgets,
            projectTime,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
      });
    })
  );
}
