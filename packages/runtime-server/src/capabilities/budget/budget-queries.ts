import {
  Database,
  projectBudgetsTable,
  projectsTable,
  spendsTable,
  timeEntriesTable,
} from "@recount/db";
import { makeProjectBurns } from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import { allocateSpend } from "@recount/domain/spend";
import type { Spend, SpendAllocation } from "@recount/domain/spend";
import {
  ClientId,
  ProjectId,
  requirePermission,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { SpendRow } from "#capabilities/spend/adapters";

import { ProjectBudgetRow } from "./project-budget-row.ts";

const ProjectRow = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
});

const ProjectTimeEntryRow = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  projectId: ProjectId,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

interface AllocatedSpendView extends Spend {
  readonly allocation: SpendAllocation;
}

interface BudgetQueriesShape {
  readonly listProjectBurns: Effect.Effect<
    ReadonlyArray<ProjectBurn>,
    AuthorizationError
  >;
  /** Every Spend, latest period first, with how it splits across Projects. */
  readonly listSpends: Effect.Effect<
    ReadonlyArray<AllocatedSpendView>,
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

      const listProjectTimeEntries = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectTimeEntryRow,
        execute: () =>
          database.drizzle
            .select({
              workspaceMemberId: timeEntriesTable.workspaceMemberId,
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

      const listSpendRows = SqlSchema.findAll({
        Request: Schema.Void,
        Result: SpendRow,
        execute: () =>
          database.drizzle
            .select()
            .from(spendsTable)
            .where(eq(spendsTable.workspaceId, workspaceActor.workspaceId))
            .orderBy(desc(spendsTable.periodStart), desc(spendsTable.id))
            .execute(),
      });

      return BudgetQueries.of({
        listProjectBurns: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings, hourlyRates } = yield* billingQueries.get;

          const [projects, timeEntries, projectBudgets, spends] =
            yield* Effect.all(
              [
                listProjects(),
                listProjectTimeEntries(),
                listProjectBudgets(),
                listSpendRows(),
              ],
              { concurrency: 1 }
            ).pipe(Effect.orDie);

          return makeProjectBurns({
            currency: settings.currency,
            hourlyRates,
            projects,
            projectBudgets,
            spends,
            timeEntries,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
        listSpends: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings } = yield* billingQueries.get;

          const [spends, timeEntries] = yield* Effect.all(
            [listSpendRows(), listProjectTimeEntries()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return spends.map((spend) => ({
            ...spend,
            allocation: allocateSpend(spend, timeEntries, settings.currency),
          }));
        }).pipe(Effect.withSpan("BudgetQueries.listSpends")),
      });
    })
  );
}
