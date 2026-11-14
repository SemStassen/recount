import { Database, spendsTable, timeEntriesTable } from "@recount/db";
import type { ProjectTime, Spend } from "@recount/domain/spend";
import {
  ProjectId,
  requirePermission,
  SpendId,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { Array, Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { SpendRow } from "./spend-row.ts";

interface SpendView extends Spend {
  /** A Workspace Member's Project time that starts in the period. Empty for a Project's Spend. */
  readonly memberTime: ReadonlyArray<ProjectTime>;
}

const SpendMemberTimeRow = Schema.Struct({
  spendId: SpendId,
  projectId: ProjectId,
  duration: Schema.DurationFromMillis,
});

interface SpendQueriesShape {
  readonly list: Effect.Effect<ReadonlyArray<SpendView>, AuthorizationError>;
}

export class SpendQueries extends Context.Service<
  SpendQueries,
  SpendQueriesShape
>()("@recount/runtime-server/spend/SpendQueries") {
  static readonly layer = Layer.effect(
    SpendQueries,
    Effect.gen(function* () {
      const database = yield* Database;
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

      const listSpendMemberTime = SqlSchema.findAll({
        Request: Schema.Void,
        Result: SpendMemberTimeRow,
        execute: () =>
          database.drizzle
            .select({
              spendId: spendsTable.id,
              projectId: sql<string>`${timeEntriesTable.projectId}`,
              duration: sql<number>`(sum(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt})) * 1000)::float8`,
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
            .where(eq(spendsTable.workspaceId, workspaceActor.workspaceId))
            .groupBy(spendsTable.id, timeEntriesTable.projectId)
            .execute(),
      });

      return SpendQueries.of({
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const spends = yield* listSpends().pipe(Effect.orDie);

          const memberTime = yield* listSpendMemberTime().pipe(
            Effect.map(Array.groupBy(({ spendId }) => spendId)),
            Effect.orDie
          );

          return spends.map((spend) => ({
            ...spend,
            memberTime: (memberTime[spend.id] ?? []).map(
              ({ projectId, duration }) => ({ projectId, duration })
            ),
          }));
        }).pipe(Effect.withSpan("SpendQueries.list")),
      });
    })
  );
}
