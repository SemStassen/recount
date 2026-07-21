import {
  EntitySchema,
  ProjectId,
  TrackedTimeId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import { DateTime, Effect, Schema } from "effect";

import { StopBeforeStartError } from "./time-tracking-errors";

const ProjectAssignment = Schema.NullOr(ProjectId);

export interface TrackedTimeScope {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
}

export class Timer extends EntitySchema.Class<Timer>("Timer")({
  _tag: EntitySchema.Field({
    entity: Schema.tag("Timer"),
    create: Schema.tag("Timer"),
  }),
  id: EntitySchema.UuidV7Create(TrackedTimeId),
  workspaceId: EntitySchema.Field({
    entity: WorkspaceId,
    create: WorkspaceId,
  }),
  workspaceMemberId: EntitySchema.Field({
    entity: WorkspaceMemberId,
    create: WorkspaceMemberId,
  }),
  projectId: EntitySchema.Field({
    entity: ProjectAssignment,
    create: Schema.optionalKey(ProjectAssignment),
  }),
  startedAt: EntitySchema.Field({
    entity: Schema.DateTimeUtc,
    create: Schema.DateTimeUtc,
  }),
}) {}

class TimeEntryEntity extends EntitySchema.Class<TimeEntryEntity>("TimeEntry")({
  _tag: EntitySchema.Field({
    entity: Schema.tag("TimeEntry"),
    create: Schema.tag("TimeEntry"),
  }),
  id: EntitySchema.UuidV7Create(TrackedTimeId),
  workspaceId: EntitySchema.Field({
    entity: WorkspaceId,
    create: WorkspaceId,
  }),
  workspaceMemberId: EntitySchema.Field({
    entity: WorkspaceMemberId,
    create: WorkspaceMemberId,
  }),
  projectId: EntitySchema.Field({
    entity: ProjectAssignment,
    create: Schema.optionalKey(ProjectAssignment),
    patch: Schema.optionalKey(ProjectAssignment),
  }),
  startedAt: EntitySchema.Field({
    entity: Schema.DateTimeUtc,
    create: Schema.DateTimeUtc,
    patch: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  stoppedAt: EntitySchema.Field({
    entity: Schema.DateTimeUtc,
    create: Schema.DateTimeUtc,
    patch: Schema.optionalKey(Schema.DateTimeUtc),
  }),
}) {}

const isValidRange = (entry: {
  readonly startedAt: typeof Schema.DateTimeUtc.Type;
  readonly stoppedAt: typeof Schema.DateTimeUtc.Type;
}) =>
  DateTime.toEpochMillis(entry.stoppedAt) >=
  DateTime.toEpochMillis(entry.startedAt);

const schema = TimeEntryEntity.check(
  Schema.makeFilter((entry) =>
    isValidRange(entry)
      ? undefined
      : "A Time Entry stop cannot precede its start"
  )
);

export type TimeEntry = typeof schema.Type;

type TimeEntryCreate = Omit<TimeEntry, "_tag">;

const create = (
  input: TimeEntryCreate
): Effect.Effect<TimeEntry, StopBeforeStartError> =>
  isValidRange(input)
    ? Effect.succeed(TimeEntryEntity.make(input))
    : Effect.fail(
        new StopBeforeStartError({
          trackedTimeId: input.id,
          startedAt: input.startedAt,
          stoppedAt: input.stoppedAt,
        })
      );

export const TimeEntry = {
  schema,
  fields: TimeEntryEntity.fields,
  patch: TimeEntryEntity.patch,
  create,
  complete: (timer: Timer, stoppedAt: TimeEntry["stoppedAt"]) =>
    create({
      id: timer.id,
      workspaceId: timer.workspaceId,
      workspaceMemberId: timer.workspaceMemberId,
      projectId: timer.projectId,
      startedAt: timer.startedAt,
      stoppedAt,
    }),
  correct: (timeEntry: TimeEntry, patch: typeof TimeEntryEntity.patch.Type) =>
    create({
      id: timeEntry.id,
      workspaceId: timeEntry.workspaceId,
      workspaceMemberId: timeEntry.workspaceMemberId,
      projectId:
        patch.projectId === undefined ? timeEntry.projectId : patch.projectId,
      startedAt: patch.startedAt ?? timeEntry.startedAt,
      stoppedAt: patch.stoppedAt ?? timeEntry.stoppedAt,
    }),
  decode: Schema.decodeUnknownEffect(schema),
} as const;

export type TrackedTime = Timer | TimeEntry;

export const isTimer = (trackedTime: TrackedTime): trackedTime is Timer =>
  trackedTime._tag === "Timer";

export const isTimeEntry = (
  trackedTime: TrackedTime
): trackedTime is TimeEntry => trackedTime._tag === "TimeEntry";

export const TrackedTime = Object.assign(
  Schema.Union([Timer, TimeEntry.schema]),
  {
    isTimer,
    isTimeEntry,
  }
);
