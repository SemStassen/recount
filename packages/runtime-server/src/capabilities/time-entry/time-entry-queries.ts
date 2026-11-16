import { Database, timeEntriesTable } from "@recount/db";
import { timeEntryScope } from "@recount/domain/time-entry";
import type { TimeEntry } from "@recount/domain/time-entry";
import {
  ActivityId,
  hasPermission,
  ProjectId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq, gt, gte, lt, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { TimeEntryRow } from "./time-entry-row.ts";
import { timeEntriesInScope } from "./time-entry-scope.sql.ts";

const RangeRequest = Schema.Struct({
  start: Schema.DateTimeUtcFromDate,
  end: Schema.DateTimeUtcFromDate,
});

type Range = typeof RangeRequest.Type;

/** The Time Entries of one Workspace Member (or of colleagues) that share a Project, Activity and duration. */
const ReportTime = Schema.Struct({
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  isOwn: Schema.Boolean,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  entryDuration: Schema.DurationFromMillis,
  entryCount: Schema.Int,
});

type ReportTime = typeof ReportTime.Type;

interface ReportTimeView {
  /** Whether the Workspace has any Time Entry, so a new Workspace reads apart from a quiet period. */
  readonly hasTimeEntries: boolean;
  readonly time: ReadonlyArray<ReportTime>;
}

interface TimeEntryQueriesShape {
  /** The actor's Time Entries that overlap [start, end). */
  readonly list: (range: Range) => Effect.Effect<ReadonlyArray<TimeEntry>>;
  /**
   * Everyone's time that starts in [start, end), grouped so each entry is still priced on its own.
   * Only an actor who manages Time Entries learns who logged it.
   */
  readonly listReportTime: (range: Range) => Effect.Effect<ReportTimeView>;
  /** The Time Entries that start in [start, end) and that the actor may export. */
  readonly listForExport: (
    range: Range
  ) => Effect.Effect<ReadonlyArray<TimeEntry>>;
}

const entryMillis = sql<number>`(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt}) * 1000)::float8`;

export class TimeEntryQueries extends Context.Service<
  TimeEntryQueries,
  TimeEntryQueriesShape
>()("@recount/runtime-server/time-entry/TimeEntryQueries") {
  static readonly layer = Layer.effect(
    TimeEntryQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;
      const { workspaceId, workspaceMemberId } = workspaceActor;

      const startsIn = ({ start, end }: typeof RangeRequest.Encoded) =>
        and(
          eq(timeEntriesTable.workspaceId, workspaceId),
          gte(timeEntriesTable.startedAt, start),
          lt(timeEntriesTable.startedAt, end)
        );

      const listTimeEntriesInRange = SqlSchema.findAll({
        Request: RangeRequest,
        Result: TimeEntryRow,
        execute: ({ start, end }) =>
          database.drizzle
            .select()
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceId),
                eq(timeEntriesTable.workspaceMemberId, workspaceMemberId),
                lt(timeEntriesTable.startedAt, end),
                gt(timeEntriesTable.stoppedAt, start)
              )
            )
            .execute(),
      });

      const seesWhoLogged = hasPermission(
        workspaceActor.role,
        "manageTimeEntries"
      );

      const listReportTimeRows = SqlSchema.findAll({
        Request: RangeRequest,
        Result: ReportTime,
        execute: (range) => {
          // Without the permission, colleagues' time groups as one, so no row count reveals how many logged it.
          const entries = database.drizzle
            .select({
              workspaceMemberId: seesWhoLogged
                ? sql<string>`${timeEntriesTable.workspaceMemberId}`.as(
                    "workspace_member_id"
                  )
                : sql<null>`null::uuid`.as("workspace_member_id"),
              isOwn:
                sql<boolean>`${timeEntriesTable.workspaceMemberId} = ${workspaceMemberId}`.as(
                  "is_own"
                ),
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              entryDuration: entryMillis.as("entry_duration"),
            })
            .from(timeEntriesTable)
            .where(startsIn(range))
            .as("entries");

          return database.drizzle
            .select({
              workspaceMemberId: entries.workspaceMemberId,
              isOwn: entries.isOwn,
              projectId: entries.projectId,
              activityId: entries.activityId,
              entryDuration: entries.entryDuration,
              entryCount: sql<number>`count(*)::int`,
            })
            .from(entries)
            .groupBy(
              entries.workspaceMemberId,
              entries.isOwn,
              entries.projectId,
              entries.activityId,
              entries.entryDuration
            )
            .execute();
        },
      });

      const findAnyTimeEntry = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: Schema.Struct({}),
        execute: () =>
          database.drizzle
            .select({})
            .from(timeEntriesTable)
            .where(eq(timeEntriesTable.workspaceId, workspaceId))
            .limit(1)
            .execute(),
      });

      const listExportableTimeEntries = SqlSchema.findAll({
        Request: RangeRequest,
        Result: TimeEntryRow,
        execute: (range) =>
          database.drizzle
            .select()
            .from(timeEntriesTable)
            .where(
              and(
                startsIn(range),
                timeEntriesInScope(timeEntryScope(workspaceActor))
              )
            )
            .execute(),
      });

      return TimeEntryQueries.of({
        list: Effect.fn("TimeEntryQueries.list")(function* (range) {
          return yield* listTimeEntriesInRange(range).pipe(Effect.orDie);
        }),
        listReportTime: Effect.fn("TimeEntryQueries.listReportTime")(function* (
          range
        ) {
          const time = yield* listReportTimeRows(range);

          if (time.length > 0) {
            return { hasTimeEntries: true, time };
          }

          const anyTimeEntry = yield* findAnyTimeEntry();

          return { hasTimeEntries: Option.isSome(anyTimeEntry), time };
        }, Effect.orDie),
        listForExport: Effect.fn("TimeEntryQueries.listForExport")(
          function* (range) {
            return yield* listExportableTimeEntries(range).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
