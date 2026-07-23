import { timeRecordTable } from "@recount/db";
import { TimeEntry, TimeRecord, Timer } from "@recount/time-tracking";
import { createSelectSchema } from "drizzle-orm/effect-schema";
import {
  Effect,
  Option,
  Schema,
  SchemaIssue,
  SchemaTransformation,
} from "effect";

const timeEntryIssue = (error: unknown) =>
  new SchemaIssue.InvalidValue(Option.some(error));

const TimeRecordTableRow = createSelectSchema(timeRecordTable, {
  id: () => Timer.Schema.fields.id,
  workspaceId: () => Timer.Schema.fields.workspaceId,
  workspaceMemberId: () => Timer.Schema.fields.workspaceMemberId,
  projectId: () => Timer.Schema.fields.projectId,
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

export const TimeRecordRow = TimeRecordTableRow.pipe(
  Schema.decodeTo(
    Schema.toType(TimeRecord.Schema),
    SchemaTransformation.transformOrFail({
      decode: (row): Effect.Effect<TimeRecord.Type, SchemaIssue.Issue> => {
        const common = {
          id: row.id,
          workspaceId: row.workspaceId,
          workspaceMemberId: row.workspaceMemberId,
          projectId: row.projectId,
          startedAt: row.startedAt,
        };
        return row.stoppedAt === null
          ? Effect.succeed(
              Timer.start(
                {
                  workspaceId: row.workspaceId,
                  workspaceMemberId: row.workspaceMemberId,
                },
                common
              )
            )
          : TimeEntry.create(
              {
                workspaceId: row.workspaceId,
                workspaceMemberId: row.workspaceMemberId,
              },
              { ...common, stoppedAt: row.stoppedAt }
            ).pipe(Effect.mapError(timeEntryIssue));
      },
      encode: (
        timeRecord: TimeRecord.Type
      ): Effect.Effect<typeof TimeRecordTableRow.Type, SchemaIssue.Issue> => {
        const common = {
          id: timeRecord.id,
          workspaceId: timeRecord.workspaceId,
          workspaceMemberId: timeRecord.workspaceMemberId,
          projectId: timeRecord.projectId,
          startedAt: timeRecord.startedAt,
        };
        if (TimeRecord.isTimer(timeRecord)) {
          return Effect.succeed({ ...common, stoppedAt: null });
        }
        return TimeEntry.create(
          {
            workspaceId: timeRecord.workspaceId,
            workspaceMemberId: timeRecord.workspaceMemberId,
          },
          timeRecord
        ).pipe(
          Effect.mapError(timeEntryIssue),
          Effect.map((timeEntry) => ({
            ...common,
            stoppedAt: timeEntry.stoppedAt,
          }))
        );
      },
    })
  )
);
