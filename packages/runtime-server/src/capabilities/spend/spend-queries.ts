import { Database, spendsTable } from "@recount/db";
import { allocateSpend } from "@recount/domain/spend";
import type { Spend, SpendAllocation } from "@recount/domain/spend";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { desc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { BillingQueries } from "#capabilities/billing";
import { makeListProjectTimeEntries } from "#capabilities/time-entry";

import { SpendRow } from "./spend-row.ts";

interface AllocatedSpendView extends Spend {
  readonly allocation: SpendAllocation;
}

interface SpendQueriesShape {
  /** Every Spend, latest period first, with how it splits across Projects. */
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

      const listProjectTimeEntries = makeListProjectTimeEntries(
        database,
        workspaceActor.workspaceId
      );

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
