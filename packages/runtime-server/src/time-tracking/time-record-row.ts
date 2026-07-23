import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import { timeRecordTable } from "@recount/db";
import { TimeRecord } from "@recount/time-tracking";
import { createSelectSchema } from "drizzle-orm/effect-schema";
import {
  Effect,
  Option,
  Schema,
  SchemaIssue,
  SchemaTransformation,
} from "effect";

const timeRecordIssue = (error: unknown) =>
  new SchemaIssue.InvalidValue(Option.some(error));

const TimeRecordTableRow = createSelectSchema(timeRecordTable, {
  id: () => TimeRecordId,
  workspaceId: () => WorkspaceId,
  workspaceMemberId: () => WorkspaceMemberId,
  projectId: () => Schema.NullOr(ProjectId),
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
          ? Effect.succeed(TimeRecord.Schema.cases.Timer.make(common))
          : TimeRecord.Schema.cases.TimeEntry.makeEffect({
              ...common,
              stoppedAt: row.stoppedAt,
            }).pipe(Effect.mapError(timeRecordIssue));
      },
      encode: (timeRecord) =>
        TimeRecord.Schema.makeEffect(timeRecord).pipe(
          Effect.mapError(timeRecordIssue),
          Effect.map((validated) => {
            const { _tag: _, ...row } = validated;
            return {
              ...row,
              stoppedAt: TimeRecord.isTimer(validated)
                ? null
                : validated.stoppedAt,
            };
          })
        ),
    })
  )
);
