import { trackedTimeTable } from "@recount/db";
import { TimeEntry, Timer, TrackedTime } from "@recount/time-tracking";
import type { TrackedTime as TrackedTimeType } from "@recount/time-tracking";
import {
  createSelectSchema,
  createUpdateSchema,
} from "drizzle-orm/effect-schema";
import { Effect, Schema, SchemaTransformation } from "effect";
import type { SchemaIssue } from "effect";

const schemaErrorIssue = (error: Schema.SchemaError) => error.issue;

const TrackedTimeTableRow = createSelectSchema(trackedTimeTable, {
  id: () => Timer.fields.id,
  workspaceId: () => Timer.fields.workspaceId,
  workspaceMemberId: () => Timer.fields.workspaceMemberId,
  projectId: () => Timer.fields.projectId,
  startedAt: () => Schema.DateTimeUtcFromDate,
  stoppedAt: () => Schema.DateTimeUtcFromDate,
}).mapFields((fields) => ({
  id: fields.id,
  workspaceId: fields.workspaceId,
  workspaceMemberId: fields.workspaceMemberId,
  projectId: fields.projectId,
  startedAt: fields.startedAt,
  stoppedAt: fields.stoppedAt,
}));

export const TrackedTimeRow = TrackedTimeTableRow.pipe(
  Schema.decodeTo(
    Schema.toType(TrackedTime),
    SchemaTransformation.transformOrFail({
      decode: (row): Effect.Effect<TrackedTimeType, SchemaIssue.Issue> => {
        const common = {
          id: row.id,
          workspaceId: row.workspaceId,
          workspaceMemberId: row.workspaceMemberId,
          projectId: row.projectId,
          startedAt: row.startedAt,
        };
        return row.stoppedAt === null
          ? Effect.succeed(Timer.make(common))
          : TimeEntry.decode({
              _tag: "TimeEntry" as const,
              ...common,
              stoppedAt: row.stoppedAt,
            }).pipe(Effect.mapError(schemaErrorIssue));
      },
      encode: (trackedTime: TrackedTimeType) =>
        Effect.succeed({
          id: trackedTime.id,
          workspaceId: trackedTime.workspaceId,
          workspaceMemberId: trackedTime.workspaceMemberId,
          projectId: trackedTime.projectId,
          startedAt: trackedTime.startedAt,
          stoppedAt:
            trackedTime._tag === "Timer" ? null : trackedTime.stoppedAt,
        }),
    })
  )
);

const TimeEntryTableUpdate = createUpdateSchema(trackedTimeTable, {
  projectId: () => TimeEntry.fields.projectId,
  startedAt: () => Schema.DateTimeUtcFromDate,
  stoppedAt: () => Schema.DateTimeUtcFromDate,
});

export const TimeEntryRowPatch = TimeEntryTableUpdate.mapFields((fields) => ({
  projectId: fields.projectId,
  startedAt: fields.startedAt,
  stoppedAt: Schema.optionalKey(Schema.DateTimeUtcFromDate),
}));
