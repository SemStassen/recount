import {
  billingSettingsTable,
  costRatesTable,
  Database,
  hourlyRatesTable,
  projectBudgetsTable,
} from "@recount/db";
import { BillingSettings } from "@recount/domain/billing";
import type {
  CostRate,
  HourlyRate,
  ProjectBudget,
} from "@recount/domain/billing";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { CostRateRow } from "./cost-rate-row.ts";
import { HourlyRateRow } from "./hourly-rate-row.ts";
import { ProjectBudgetRow } from "./project-budget-row.ts";

interface BillingQueriesShape {
  readonly get: Effect.Effect<
    {
      readonly settings: BillingSettings;
      readonly hourlyRates: ReadonlyArray<HourlyRate>;
      readonly costRates: ReadonlyArray<CostRate>;
      readonly projectBudgets: ReadonlyArray<ProjectBudget>;
    },
    AuthorizationError
  >;
}

export class BillingQueries extends Context.Service<
  BillingQueries,
  BillingQueriesShape
>()("@recount/runtime-server/billing/BillingQueries") {
  static readonly layer = Layer.effect(
    BillingQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const findSettings = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: BillingSettings,
        execute: () =>
          database.drizzle
            .select()
            .from(billingSettingsTable)
            .where(
              eq(billingSettingsTable.workspaceId, workspaceActor.workspaceId)
            )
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
            .where(eq(hourlyRatesTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      const listCostRates = SqlSchema.findAll({
        Request: Schema.Void,
        Result: CostRateRow,
        execute: () =>
          database.drizzle
            .select()
            .from(costRatesTable)
            .where(eq(costRatesTable.workspaceId, workspaceActor.workspaceId))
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

      return BillingQueries.of({
        get: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          // A Workspace that never changed its Billing Settings has no stored row yet.
          const settings = yield* findSettings().pipe(
            Effect.map(Option.getOrElse(() => BillingSettings.make({}))),
            Effect.orDie
          );

          const hourlyRates = yield* listHourlyRates().pipe(Effect.orDie);
          const costRates = yield* listCostRates().pipe(Effect.orDie);
          const projectBudgets = yield* listProjectBudgets().pipe(Effect.orDie);

          return { settings, hourlyRates, costRates, projectBudgets };
        }).pipe(Effect.withSpan("BillingQueries.get")),
      });
    })
  );
}
