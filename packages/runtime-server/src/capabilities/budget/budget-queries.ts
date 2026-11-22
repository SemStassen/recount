import {
  Database,
  projectBudgetsTable,
  projectsTable,
  spendsTable,
  workspacesTable,
  timeEntriesTable,
} from "@recount/db";
import { makeProjectBurns } from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import {
  ClientId,
  ProjectId,
  requirePermission,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { SpendRow } from "#capabilities/spend/adapters";
import { TimeEntryIntervalRow } from "#capabilities/time-entry/adapters";
import { WorkspaceRow } from "#capabilities/workspace/adapters";

import { ProjectBudgetRow } from "./project-budget-row.ts";

const ProjectTimeEntryRow = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  projectId: ProjectId,
  interval: TimeEntryIntervalRow,
});

const WorkspaceTimeZoneRow = Schema.Struct({
  timeZone: WorkspaceRow.fields.timeZone,
});

const ProjectRow = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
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

      const listSpends = SqlSchema.findAll({
        Request: Schema.Void,
        Result: SpendRow,
        execute: () =>
          database.drizzle
            .select()
            .from(spendsTable)
            .where(eq(spendsTable.workspaceId, workspaceActor.workspaceId))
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
              interval: {
                startedAt: timeEntriesTable.startedAt,
                stoppedAt: timeEntriesTable.stoppedAt,
              },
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

      const getWorkspaceTimeZone = SqlSchema.findOne({
        Request: Schema.Void,
        Result: WorkspaceTimeZoneRow,
        execute: () =>
          database.drizzle
            .select({ timeZone: workspacesTable.timeZone })
            .from(workspacesTable)
            .where(eq(workspacesTable.id, workspaceActor.workspaceId))
            .execute(),
      });

      return BudgetQueries.of({
        listProjectBurns: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings, hourlyRates } = yield* billingQueries.get;

          const [projects, projectBudgets, spends, timeEntries, { timeZone }] =
            yield* Effect.all(
              [
                listProjects(),
                listProjectBudgets(),
                listSpends(),
                listProjectTimeEntries(),
                getWorkspaceTimeZone(),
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
            timeZone,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
      });
    })
  );
}
