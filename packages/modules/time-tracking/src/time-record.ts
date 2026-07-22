import {
  generateUUID,
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import { DateTime, Effect, Result, Schema } from "effect";

import { StopBeforeStartError } from "./time-tracking-errors";

export interface TimeRecordScope {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
}

const GeneratedTimeRecordId = TimeRecordId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => TimeRecordId.make(generateUUID()))
  )
);

export const TimerCreate = Schema.Struct({
  id: GeneratedTimeRecordId,
  projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
  startedAt: Schema.DateTimeUtc.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});

export class Timer extends Schema.TaggedClass<Timer>()("Timer", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
}) {
  static readonly is = (timeRecord: TimeRecord): timeRecord is Timer =>
    timeRecord._tag === "Timer";

  static start(scope: TimeRecordScope, create: typeof TimerCreate.Type): Timer {
    return Timer.make({
      id: create.id,
      workspaceId: scope.workspaceId,
      workspaceMemberId: scope.workspaceMemberId,
      projectId: create.projectId ?? null,
      startedAt: create.startedAt,
    });
  }

  static stop(
    timer: Timer,
    stoppedAt: TimeEntry["stoppedAt"]
  ): Result.Result<TimeEntry, StopBeforeStartError> {
    return TimeEntry.create(
      {
        workspaceId: timer.workspaceId,
        workspaceMemberId: timer.workspaceMemberId,
      },
      {
        id: timer.id,
        projectId: timer.projectId,
        startedAt: timer.startedAt,
        stoppedAt,
      }
    );
  }
}

export const TimeEntryCreate = Schema.Struct({
  id: GeneratedTimeRecordId,
  projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
});

export const TimeEntryUpdate = Schema.Struct({
  projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
  startedAt: Schema.optionalKey(Schema.DateTimeUtc),
  stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
});

interface TimeRange {
  readonly startedAt: typeof Schema.DateTimeUtc.Type;
  readonly stoppedAt: typeof Schema.DateTimeUtc.Type;
}

const hasValidRange = (entry: TimeRange) =>
  DateTime.isGreaterThanOrEqualTo(entry.stoppedAt, entry.startedAt);

export class TimeEntry extends Schema.TaggedClass<TimeEntry>()("TimeEntry", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
}) {
  static readonly is = (timeRecord: TimeRecord): timeRecord is TimeEntry =>
    timeRecord._tag === "TimeEntry";

  static create(
    scope: TimeRecordScope,
    create: typeof TimeEntryCreate.Type
  ): Result.Result<TimeEntry, StopBeforeStartError> {
    const fields = {
      id: create.id,
      workspaceId: scope.workspaceId,
      workspaceMemberId: scope.workspaceMemberId,
      projectId: create.projectId ?? null,
      startedAt: create.startedAt,
      stoppedAt: create.stoppedAt,
    };

    if (!hasValidRange(fields)) {
      return Result.fail(
        new StopBeforeStartError({
          timeRecordId: fields.id,
          startedAt: fields.startedAt,
          stoppedAt: fields.stoppedAt,
        })
      );
    }
    return Result.succeed(TimeEntry.make(fields));
  }

  static update(
    timeEntry: TimeEntry,
    update: typeof TimeEntryUpdate.Type
  ): Result.Result<TimeEntry, StopBeforeStartError> {
    let { projectId } = timeEntry;
    const { projectId: updatedProjectId } = update;
    if (updatedProjectId !== undefined) {
      projectId = updatedProjectId;
    }

    return TimeEntry.create(
      {
        workspaceId: timeEntry.workspaceId,
        workspaceMemberId: timeEntry.workspaceMemberId,
      },
      {
        id: timeEntry.id,
        projectId,
        startedAt: update.startedAt ?? timeEntry.startedAt,
        stoppedAt: update.stoppedAt ?? timeEntry.stoppedAt,
      }
    );
  }
}

export type TimeRecord = Timer | TimeEntry;

export const TimeRecord = Schema.Union([Timer, TimeEntry]);
