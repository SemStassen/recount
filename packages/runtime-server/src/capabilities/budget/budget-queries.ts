import {
  Database,
  projectBudgetsTable,
  projectsTable,
  spendsTable,
  workspacesTable,
  timeEntriesTable,
} from "@recount/db";
import { makeProjectBurns, makeRetainerPeriods } from "@recount/domain/budget";
import type {
  ProjectBurn,
  ProjectBurnSources,
  RetainerPeriod,
} from "@recount/domain/budget";
import {
  ClientId,
  ProjectId,
  requirePermission,
  WorkspaceActor,
  WorkspaceMemberId,
  TimeRangeFromDate,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq, isNotNull } from "drizzle-orm";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { SpendRow } from "#capabilities/spend/adapters";
import { WorkspaceRow } from "#capabilities/workspace/adapters";

import { ProjectBudgetRow } from "./project-budget-row.ts";

const ProjectTimeEntryRow = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  projectId: ProjectId,
  interval: TimeRangeFromDate,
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
  readonly listRetainerPeriods: Effect.Effect<
    ReadonlyArray<RetainerPeriod>,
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
                start: timeEntriesTable.startedAt,
                end: timeEntriesTable.stoppedAt,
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

      const loadProjectBurnSources: Effect.Effect<
        ProjectBurnSources,
        AuthorizationError
      > = Effect.gen(function* () {
        yield* requirePermission(workspaceActor, "budget:read");
        yield* requirePermission(workspaceActor, "billing:read");
        yield* requirePermission(workspaceActor, "spend:read");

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

        return {
          currency: settings.currency,
          hourlyRates,
          projects,
          projectBudgets,
          spends,
          timeEntries,
          timeZone,
        };
      });

      return BudgetQueries.of({
        listProjectBurns: loadProjectBurnSources.pipe(
          Effect.map(makeProjectBurns),
          Effect.withSpan("BudgetQueries.listProjectBurns")
        ),
        listRetainerPeriods: Effect.gen(function* () {
          const projectBurnSources = yield* loadProjectBurnSources;

          return makeRetainerPeriods({
            ...projectBurnSources,
            now: yield* DateTime.now,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listRetainerPeriods")),
      });
    })
  );
}
