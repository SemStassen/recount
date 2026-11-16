import {
  Database,
  projectBudgetsTable,
  projectsTable,
  timeEntriesTable,
} from "@recount/db";
import { makeProjectBurns } from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import { ClientId, ProjectId, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { eq, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";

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
      const billingQueries = yield* BillingQueries;
      const { workspaceId } = yield* WorkspaceActor;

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
          const { settings, hourlyRates } = yield* billingQueries.get;

          const [projectTime, projectBudgets] = yield* Effect.all(
            [listProjectTime(), listProjectBudgets()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return makeProjectBurns({
            currency: settings.currency,
            hourlyRates,
            projectBudgets,
            projectTime,
          });
        }).pipe(Effect.withSpan("BudgetQueries.listProjectBurns")),
      });
    })
  );
}
