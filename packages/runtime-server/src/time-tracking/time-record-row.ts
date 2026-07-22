import { timeRecordTable } from "@recount/db";
import { TimeEntry, Timer, TimeRecord } from "@recount/time-tracking";
import type { TimeRecord as TimeRecordType } from "@recount/time-tracking";
import {
  createSelectSchema,
  createUpdateSchema,
} from "drizzle-orm/effect-schema";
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

export const TimeRecordRow = TimeRecordTableRow.pipe(
  Schema.decodeTo(
    Schema.toType(TimeRecord),
    SchemaTransformation.transformOrFail({
      decode: (row): Effect.Effect<TimeRecordType, SchemaIssue.Issue> => {
        const common = {
          id: row.id,
          workspaceId: row.workspaceId,
          workspaceMemberId: row.workspaceMemberId,
          projectId: row.projectId,
          startedAt: row.startedAt,
        };
        return row.stoppedAt === null
          ? Effect.succeed(Timer.make(common))
          : Effect.fromResult(
              TimeEntry.create(
                {
                  workspaceId: row.workspaceId,
                  workspaceMemberId: row.workspaceMemberId,
                },
                { ...common, stoppedAt: row.stoppedAt }
              )
            ).pipe(Effect.mapError(timeEntryIssue));
      },
      encode: (
        timeRecord: TimeRecordType
      ): Effect.Effect<typeof TimeRecordTableRow.Type, SchemaIssue.Issue> => {
        const common = {
          id: timeRecord.id,
          workspaceId: timeRecord.workspaceId,
          workspaceMemberId: timeRecord.workspaceMemberId,
          projectId: timeRecord.projectId,
          startedAt: timeRecord.startedAt,
        };
        if (Timer.is(timeRecord)) {
          return Effect.succeed({ ...common, stoppedAt: null });
        }
        return Effect.fromResult(
          TimeEntry.create(
            {
              workspaceId: timeRecord.workspaceId,
              workspaceMemberId: timeRecord.workspaceMemberId,
            },
            timeRecord
          )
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

const TimeEntryTableUpdate = createUpdateSchema(timeRecordTable, {
  projectId: () => TimeEntry.fields.projectId,
  startedAt: () => Schema.DateTimeUtcFromDate,
  stoppedAt: () => Schema.DateTimeUtcFromDate,
});

export const TimeEntryRowPatch = TimeEntryTableUpdate.mapFields((fields) => ({
  projectId: fields.projectId,
  startedAt: fields.startedAt,
  stoppedAt: Schema.optionalKey(Schema.DateTimeUtcFromDate),
}));
