import {
  billingSettingsTable,
  Database,
  hourlyRatesTable,
  projectBudgetsTable,
  projectsTable,
  spendsTable,
  timeEntriesTable,
} from "@recount/db";
import { BillingSettings } from "@recount/domain/billing";
import { makeProjectBurns } from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import { allocateSpend } from "@recount/domain/spend";
import type { Spend, SpendAllocation } from "@recount/domain/spend";
import {
  ClientId,
  ProjectId,
  requirePermission,
  SpendId,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { Array, Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { HourlyRateRow } from "#capabilities/billing/adapters";
import { SpendRow } from "#capabilities/spend/adapters";

import { ProjectBudgetRow } from "./project-budget-row.ts";

interface AllocatedSpendView extends Spend {
  readonly allocation: SpendAllocation;
}

const trackedMillis = sql<number>`(sum(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt})) * 1000)::float8`;

const entryMillis = sql<number>`(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt}) * 1000)::float8`;

const ProjectEntryTimeRow = Schema.Struct({
  projectId: ProjectId,
  clientId: Schema.NullOr(ClientId),
  entryDuration: Schema.DurationFromMillis,
  entryCount: Schema.Int,
});

const SpendMemberTimeRow = Schema.Struct({
  spendId: SpendId,
  projectId: ProjectId,
  duration: Schema.DurationFromMillis,
});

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

      const listSpendRows = SqlSchema.findAll({
        Request: Schema.Void,
        Result: SpendRow,
        execute: () =>
          database.drizzle
            .select()
            .from(spendsTable)
            .where(eq(spendsTable.workspaceId, workspaceId))
            .orderBy(desc(spendsTable.periodStart), desc(spendsTable.id))
            .execute(),
      });

      const listSpendMemberTime = SqlSchema.findAll({
        Request: Schema.Void,
        Result: SpendMemberTimeRow,
        execute: () =>
          database.drizzle
            .select({
              spendId: spendsTable.id,
              projectId: sql<string>`${timeEntriesTable.projectId}`,
              duration: trackedMillis,
            })
            .from(spendsTable)
            .innerJoin(
              timeEntriesTable,
              and(
                eq(timeEntriesTable.workspaceId, spendsTable.workspaceId),
                eq(
                  timeEntriesTable.workspaceMemberId,
                  spendsTable.workspaceMemberId
                ),
                gte(timeEntriesTable.startedAt, spendsTable.periodStart),
                lt(timeEntriesTable.startedAt, spendsTable.periodEnd),
                isNotNull(timeEntriesTable.projectId)
              )
            )
            .where(eq(spendsTable.workspaceId, workspaceId))
            .groupBy(spendsTable.id, timeEntriesTable.projectId)
            .execute(),
      });

      const loadSpends = Effect.gen(function* () {
        const { currency } = yield* findSettings().pipe(
          Effect.map(Option.getOrElse(() => BillingSettings.make({})))
        );

        const memberTime = yield* listSpendMemberTime().pipe(
          Effect.map(Array.groupBy(({ spendId }) => spendId))
        );

        const spends = yield* listSpendRows();

        return {
          currency,
          spends: spends.map((spend) => ({
            ...spend,
            memberTime: (memberTime[spend.id] ?? []).map(
              ({ projectId, duration }) => ({ projectId, duration })
            ),
          })),
        };
      }).pipe(Effect.orDie);

      return BudgetQueries.of({
        listProjectBurns: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { currency, spends } = yield* loadSpends;

          const [projectTime, projectBudgets, hourlyRates] = yield* Effect.all(
            [listProjectTime(), listProjectBudgets(), listHourlyRates()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return makeProjectBurns({
            currency,
            hourlyRates,
            projectBudgets,
            projectTime,
            spends,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
        listSpends: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { currency, spends } = yield* loadSpends;

          return spends.map(({ memberTime, ...spend }) => ({
            ...spend,
            allocation: allocateSpend(spend, memberTime, currency),
          }));
        }).pipe(Effect.withSpan("BudgetQueries.listSpends")),
      });
    })
  );
}
