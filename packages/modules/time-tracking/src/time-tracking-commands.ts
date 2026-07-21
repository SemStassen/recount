import { ProjectId, TimeRecordId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";
import { Model } from "effect/unstable/schema";

import { TimeEntry, Timer, TimeRecord } from "./time-record";
import type { TimeRecordScope } from "./time-record";
import {
  ExpectedTimeEntryError,
  TimerAlreadyRunningError,
} from "./time-tracking-errors";
import type {
  TimeRecordAlreadyExistsError,
  TimeRecordNotFoundError,
  StopBeforeStartError,
} from "./time-tracking-errors";
import { TimeTrackingRepository } from "./time-tracking-repository.service";

const ProjectAssignment = Schema.NullOr(ProjectId);

export const StartTimer = {
  Input: Schema.Struct({
    timeRecordId: Schema.optionalKey(TimeRecordId),
    projectId: Schema.optionalKey(ProjectAssignment),
    startedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: Schema.Struct({
    timeRecordId: Model.UuidV7WithGenerate(TimeRecordId),
    projectId: ProjectAssignment.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    startedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  }),
} as const;

export const StopTimer = {
  Input: Schema.Struct({
    timeRecordId: TimeRecordId,
    stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: Schema.Struct({
    timeRecordId: TimeRecordId,
    stoppedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  }),
} as const;

export const CreateTimeEntry = {
  Input: Schema.Struct({
    timeRecordId: Schema.optionalKey(TimeRecordId),
    projectId: Schema.optionalKey(ProjectAssignment),
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
  Command: Schema.Struct({
    timeRecordId: Model.UuidV7WithGenerate(TimeRecordId),
    projectId: ProjectAssignment.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
} as const;

export const UpdateTimeEntry = {
  Command: Schema.Struct({
    timeRecordId: TimeRecordId,
    patch: Schema.Struct({
      projectId: Schema.optionalKey(ProjectAssignment),
      startedAt: Schema.optionalKey(Schema.DateTimeUtc),
      stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
    }),
  }),
} as const;

export const DeleteTimeEntry = {
  Command: Schema.Struct({ timeRecordId: TimeRecordId }),
} as const;

interface TimeTrackingCommandsShape {
  readonly delete: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof DeleteTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    ExpectedTimeEntryError | TimeRecordNotFoundError | RepositoryError
  >;
  readonly create: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof CreateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    StopBeforeStartError | TimeRecordAlreadyExistsError | RepositoryError
  >;
  readonly start: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof StartTimer.Command.Type;
  }) => Effect.Effect<
    Timer,
    TimeRecordAlreadyExistsError | TimerAlreadyRunningError | RepositoryError
  >;
  readonly stop: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof StopTimer.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    StopBeforeStartError | TimeRecordNotFoundError | RepositoryError
  >;
  readonly update: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof UpdateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    | ExpectedTimeEntryError
    | StopBeforeStartError
    | TimeRecordNotFoundError
    | RepositoryError
  >;
}

export class TimeTrackingCommands extends Context.Service<
  TimeTrackingCommands,
  TimeTrackingCommandsShape
>()("@recount/time-tracking/TimeTrackingCommands") {
  static readonly make = Effect.gen(function* () {
    const repository = yield* TimeTrackingRepository;

    return TimeTrackingCommands.of({
      delete: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeRecord = yield* repository.get({
            scope,
            timeRecordId: command.timeRecordId,
          });
          if (TimeRecord.isTimer(timeRecord)) {
            return yield* Effect.fail(
              new ExpectedTimeEntryError({
                timeRecordId: command.timeRecordId,
              })
            );
          }
          return yield* repository.deleteTimeEntry({
            scope,
            timeRecordId: command.timeRecordId,
          });
        }),
      create: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeEntry = yield* TimeEntry.create({
            id: command.timeRecordId,
            workspaceId: scope.workspaceId,
            workspaceMemberId: scope.workspaceMemberId,
            projectId: command.projectId,
            startedAt: command.startedAt,
            stoppedAt: command.stoppedAt,
          });
          return yield* repository.insertTimeEntry({
            scope,
            timeEntry,
          });
        }),
      start: ({ scope, command }) =>
        Effect.gen(function* () {
          const running = yield* repository.findTimer({
            scope,
          });
          if (Option.isSome(running)) {
            return yield* Effect.fail(
              new TimerAlreadyRunningError({
                workspaceMemberId: scope.workspaceMemberId,
                runningTimeRecordId: running.value.id,
              })
            );
          }
          return yield* repository.insertTimer({
            scope,
            timer: Timer.make({
              id: command.timeRecordId,
              workspaceId: scope.workspaceId,
              workspaceMemberId: scope.workspaceMemberId,
              projectId: command.projectId,
              startedAt: command.startedAt,
            }),
          });
        }),
      stop: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeRecord = yield* repository.get({
            scope,
            timeRecordId: command.timeRecordId,
          });
          if (TimeRecord.isTimeEntry(timeRecord)) {
            return timeRecord;
          }
          const timeEntry = yield* Timer.stop(timeRecord, command.stoppedAt);
          return yield* repository.stopTimer({
            scope,
            timeEntry,
          });
        }),
      update: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeRecord = yield* repository.get({
            scope,
            timeRecordId: command.timeRecordId,
          });
          if (TimeRecord.isTimer(timeRecord)) {
            return yield* Effect.fail(
              new ExpectedTimeEntryError({
                timeRecordId: command.timeRecordId,
              })
            );
          }
          if (
            Object.values(command.patch).every((value) => value === undefined)
          ) {
            return timeRecord;
          }
          const patch = TimeEntry.patch.make(command.patch);
          yield* TimeEntry.update(timeRecord, patch);
          return yield* repository.updateTimeEntry({
            scope,
            timeRecordId: command.timeRecordId,
            patch,
          });
        }),
    });
  });

  static readonly layer = Layer.effect(
    TimeTrackingCommands,
    TimeTrackingCommands.make
  );
}
