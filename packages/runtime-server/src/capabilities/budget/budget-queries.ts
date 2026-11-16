import {
  billingSettingsTable,
  Database,
  hourlyRatesTable,
  projectBudgetsTable,
  projectsTable,
  timeEntriesTable,
} from "@recount/db";
import { BillingSettings } from "@recount/domain/billing";
import { makeProjectBurns } from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import {
  ClientId,
  ProjectId,
  requirePermission,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { eq, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { HourlyRateRow } from "#capabilities/billing/adapters";

import { ProjectBudgetRow } from "./project-budget-row.ts";

const entryMillis = sql<number>`(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt}) * 1000)::float8`;

const ProjectEntryTimeRow = Schema.Struct({
  projectId: ProjectId,
  clientId: Schema.NullOr(ClientId),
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
      const workspaceActor = yield* WorkspaceActor;
      const { workspaceId } = workspaceActor;

      const findSettings = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: BillingSettings,
        execute: () =>
          database.drizzle
            .select()
            .from(billingSettingsTable)
            .where(eq(billingSettingsTable.workspaceId, workspaceId))
            .limit(1)
            .execute(),
      });

      const listHourlyRates = SqlSchema.findAll({
        Request: Schema.Void,
        Result: HourlyRateRow,
        execute: () =>
          database.drizzle
            .select()
            .from(hourlyRatesTable)
            .where(eq(hourlyRatesTable.workspaceId, workspaceId))
            .execute(),
      });

      const listProjectBudgets = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectBudgetRow,
        execute: () =>
          database.drizzle
            .select()
            .from(projectBudgetsTable)
            .where(eq(projectBudgetsTable.workspaceId, workspaceId))
            .execute(),
      });

      const listProjectTime = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectEntryTimeRow,
        execute: () =>
          database.drizzle
            .select({
              projectId: projectsTable.id,
              clientId: projectsTable.clientId,
              entryDuration: entryMillis,
              entryCount: sql<number>`count(*)::int`,
            })
            .from(timeEntriesTable)
            .innerJoin(
              projectsTable,
              eq(projectsTable.id, timeEntriesTable.projectId)
            )
            .where(eq(timeEntriesTable.workspaceId, workspaceId))
            .groupBy(projectsTable.id, entryMillis)
            .execute(),
      });

      return BudgetQueries.of({
        listProjectBurns: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { currency } = yield* findSettings().pipe(
            Effect.map(Option.getOrElse(() => BillingSettings.make({}))),
            Effect.orDie
          );

          const [projectTime, projectBudgets, hourlyRates] = yield* Effect.all(
            [listProjectTime(), listProjectBudgets(), listHourlyRates()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return makeProjectBurns({
            currency,
            hourlyRates,
            projectBudgets,
            projectTime,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
      });
    })
  );
}
