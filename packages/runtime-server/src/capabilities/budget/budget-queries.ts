import {
  billingSettingsTable,
  costRatesTable,
  Database,
  projectBudgetsTable,
  spendsTable,
  timeEntriesTable,
} from "@recount/db";
import { BillingSettings } from "@recount/domain/billing";
import { makeProjectCosts } from "@recount/domain/budget";
import type { ProjectCost } from "@recount/domain/budget";
import { allocateSpend } from "@recount/domain/spend";
import type { Spend, SpendAllocation } from "@recount/domain/spend";
import {
  ProjectId,
  requirePermission,
  SpendId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { Array, Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { CostRateRow, ProjectBudgetRow } from "#capabilities/billing/adapters";
import { SpendRow } from "#capabilities/spend/adapters";

interface AllocatedSpendView extends Spend {
  readonly allocation: SpendAllocation;
}

const trackedMillis = sql<number>`(sum(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt})) * 1000)::float8`;

const ProjectMemberTimeRow = Schema.Struct({
  projectId: ProjectId,
  workspaceMemberId: WorkspaceMemberId,
  duration: Schema.DurationFromMillis,
});

const SpendMemberTimeRow = Schema.Struct({
  spendId: SpendId,
  projectId: ProjectId,
  duration: Schema.DurationFromMillis,
});

interface BudgetQueriesShape {
  /** What each Project with time, Spend or a Project Budget has burned. */
  readonly listProjectCosts: Effect.Effect<
    ReadonlyArray<ProjectCost>,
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

      const listCostRates = SqlSchema.findAll({
        Request: Schema.Void,
        Result: CostRateRow,
        execute: () =>
          database.drizzle
            .select()
            .from(costRatesTable)
            .where(eq(costRatesTable.workspaceId, workspaceId))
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

      const listProjectMemberTime = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ProjectMemberTimeRow,
        execute: () =>
          database.drizzle
            .select({
              projectId: sql<string>`${timeEntriesTable.projectId}`,
              workspaceMemberId: timeEntriesTable.workspaceMemberId,
              duration: trackedMillis,
            })
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceId),
                isNotNull(timeEntriesTable.projectId)
              )
            )
            .groupBy(
              timeEntriesTable.projectId,
              timeEntriesTable.workspaceMemberId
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
            .where(eq(spendsTable.workspaceId, workspaceId))
            .orderBy(desc(spendsTable.periodStart), desc(spendsTable.id))
            .execute(),
      });

      // A Workspace Member's Spend splits by their Project time that starts in its period.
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
        // A Workspace that never changed its Billing Settings has no stored row yet.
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
        listProjectCosts: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { currency, spends } = yield* loadSpends;

          const [projectTime, projectBudgets, costRates] = yield* Effect.all(
            [listProjectMemberTime(), listProjectBudgets(), listCostRates()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return makeProjectCosts({
            currency,
            costRates,
            projectBudgets,
            projectTime,
            spends,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectCosts")),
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
