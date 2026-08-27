import { timeEntriesTable } from "@recount/db";
import {
  ProjectId,
  TimeEntryId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import {
  CompletedTimeEntry,
  isTimer,
  TimeEntry,
  Timer,
} from "@recount/time-tracking";
import { createSelectSchema } from "drizzle-orm/effect-schema";
import { Effect, Schema, SchemaIssue, SchemaTransformation } from "effect";

const invalidPersistedTimeEntry = () =>
  new SchemaIssue.InvalidValue({ message: "Invalid persisted time entry" });

const TimeEntryTableRow = createSelectSchema(timeEntriesTable, {
  id: () => TimeEntryId,
  workspaceId: () => WorkspaceId,
  workspaceMemberId: () => WorkspaceMemberId,
  projectId: () => Schema.NullOr(ProjectId),
  startedAt: () => Schema.DateTimeUtcFromDate,
  stoppedAt: () => Schema.DateTimeUtcFromDate,
}).mapFields((fields) => ({
  id: fields.id,
  workspaceMemberId: fields.workspaceMemberId,
  projectId: fields.projectId,
  startedAt: fields.startedAt,
  stoppedAt: fields.stoppedAt,
}));

export const TimeEntryRow = TimeEntryTableRow.pipe(
  Schema.decodeTo(
    Schema.toType(TimeEntry),
    SchemaTransformation.transformOrFail({
      decode: (row): Effect.Effect<TimeEntry, SchemaIssue.Issue> =>
        Schema.decodeUnknownEffect(
          row.stoppedAt === null ? Timer : CompletedTimeEntry
        )({
          ...row,
          _tag: row.stoppedAt === null ? "Timer" : "CompletedTimeEntry",
        }).pipe(Effect.mapError(invalidPersistedTimeEntry)),
      encode: (timeEntry) =>
        Schema.decodeUnknownEffect(TimeEntry)(timeEntry).pipe(
          Effect.mapError(invalidPersistedTimeEntry),
          Effect.map((validated) => {
            const { _tag: _, ...row } = validated;
            return {
              ...row,
              stoppedAt: isTimer(validated) ? null : validated.stoppedAt,
            };
          })
        ),
    })
  )
);
