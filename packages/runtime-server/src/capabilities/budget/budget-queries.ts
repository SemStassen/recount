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
import { and, eq, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { SpendQueries } from "#capabilities/spend";

import { ProjectBudgetRow } from "./project-budget-row.ts";

const ProjectRow = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
});

const ProjectTimeEntryRow = Schema.Struct({
  projectId: ProjectId,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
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
      const spendQueries = yield* SpendQueries;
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

      const listProjectTimeEntries = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectTimeEntryRow,
        execute: () =>
          database.drizzle
            .select({
              projectId: timeEntriesTable.projectId,
              startedAt: timeEntriesTable.startedAt,
              stoppedAt: timeEntriesTable.stoppedAt,
            })
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                isNotNull(timeEntriesTable.projectId)
              )
            )
            .execute(),
      });

      return BudgetQueries.of({
        listProjectBurns: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings, hourlyRates } = yield* billingQueries.get;
          const spends = yield* spendQueries.list;

          const [projects, timeEntries, projectBudgets] = yield* Effect.all(
            [listProjects(), listProjectTimeEntries(), listProjectBudgets()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return makeProjectBurns({
            currency: settings.currency,
            hourlyRates,
            projects,
            projectBudgets,
            spendShares: spends.flatMap(({ allocation }) => allocation.shares),
            timeEntries,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
      });
    })
  );
}
