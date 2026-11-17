import { Database, spendsTable, timeEntriesTable } from "@recount/db";
import { allocateSpend } from "@recount/domain/spend";
import type { Spend, SpendAllocation } from "@recount/domain/spend";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { ProjectTimeEntryRow } from "#capabilities/time-entry/adapters";

import { SpendRow } from "./spend-row.ts";

interface AllocatedSpendView extends Spend {
  readonly allocation: SpendAllocation;
}

interface SpendQueriesShape {
  /** Latest period first. */
  readonly list: Effect.Effect<
    ReadonlyArray<AllocatedSpendView>,
    AuthorizationError
  >;
}

export class SpendQueries extends Context.Service<
  SpendQueries,
  SpendQueriesShape
>()("@recount/runtime-server/spend/SpendQueries") {
  static readonly layer = Layer.effect(
    SpendQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const billingQueries = yield* BillingQueries;
      const workspaceActor = yield* WorkspaceActor;

      const listSpends = SqlSchema.findAll({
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

      return SpendQueries.of({
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings } = yield* billingQueries.get;

          const [spends, timeEntries] = yield* Effect.all(
            [listSpends(), listProjectTimeEntries()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return spends.map((spend) => ({
            ...spend,
            allocation: allocateSpend(spend, timeEntries, settings.currency),
          }));
        }).pipe(Effect.withSpan("SpendQueries.list")),
      });
    })
  );
}
