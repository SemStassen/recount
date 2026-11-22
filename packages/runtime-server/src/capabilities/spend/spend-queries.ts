import {
  Database,
  spendsTable,
  timeEntriesTable,
  workspacesTable,
} from "@recount/db";
import { allocateSpends } from "@recount/domain/spend";
import type { SpendAllocation } from "@recount/domain/spend";
import {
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
import { TimeEntryIntervalRow } from "#capabilities/time-entry/adapters";
import { WorkspaceRow } from "#capabilities/workspace/adapters";

import { SpendRow } from "./spend-row.ts";

const ProjectTimeEntryRow = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  projectId: ProjectId,
  interval: TimeEntryIntervalRow,
});

const WorkspaceTimeZoneRow = Schema.Struct({
  timeZone: WorkspaceRow.fields.timeZone,
});

interface SpendQueriesShape {
  readonly list: Effect.Effect<
    ReadonlyArray<SpendAllocation>,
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

      return SpendQueries.of({
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "viewRates");

          const { settings } = yield* billingQueries.get;

          const [spends, timeEntries, { timeZone }] = yield* Effect.all(
            [listSpends(), listProjectTimeEntries(), getWorkspaceTimeZone()],
            { concurrency: 1 }
          ).pipe(Effect.orDie);

          return allocateSpends({
            spends,
            timeEntries,
            currency: settings.currency,
            timeZone,
          });
        }).pipe(Effect.withSpan("SpendQueries.list")),
      });
    })
  );
}
