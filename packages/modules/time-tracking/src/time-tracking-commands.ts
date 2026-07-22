import { TimeRecordId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";

import {
  TimeEntry,
  TimeEntryCreate,
  TimeEntryUpdate,
  Timer,
  TimerCreate,
} from "./time-record";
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

export const StartTimer = {
  Input: Schema.Struct({
    id: Schema.optionalKey(TimeRecordId),
    projectId: TimerCreate.fields.projectId,
    startedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: TimerCreate,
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
    id: Schema.optionalKey(TimeRecordId),
    projectId: TimeEntryCreate.fields.projectId,
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
  Command: TimeEntryCreate,
} as const;

export const UpdateTimeEntry = {
  Command: Schema.Struct({
    timeRecordId: TimeRecordId,
    patch: TimeEntryUpdate,
  }),
} as const;

export const DeleteTimeEntry = {
  Command: Schema.Struct({ timeRecordId: TimeRecordId }),
} as const;

interface TimeTrackingCommandsShape {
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
  readonly create: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof CreateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    StopBeforeStartError | TimeRecordAlreadyExistsError | RepositoryError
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
  readonly delete: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof DeleteTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    ExpectedTimeEntryError | TimeRecordNotFoundError | RepositoryError
  >;
}

export class TimeTrackingCommands extends Context.Service<
  TimeTrackingCommands,
  TimeTrackingCommandsShape
>()("@recount/time-tracking/TimeTrackingCommands") {
  static readonly make = Effect.gen(function* () {
    const timeTrackingRepo = yield* TimeTrackingRepository;

    return TimeTrackingCommands.of({
      start: ({ scope, command }) =>
        Effect.gen(function* () {
          const running = yield* timeTrackingRepo.findTimer({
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
          return yield* timeTrackingRepo.insertTimer({
            scope,
            timer: Timer.start(scope, command),
          });
        }),
      stop: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeRecord = yield* timeTrackingRepo.get({
            scope,
            timeRecordId: command.timeRecordId,
          });
          if (TimeEntry.is(timeRecord)) {
            return timeRecord;
          }
          const timeEntry = yield* Effect.fromResult(
            Timer.stop(timeRecord, command.stoppedAt)
          );
          return yield* timeTrackingRepo.stopTimer({
            scope,
            timeEntry,
          });
        }),
      create: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeEntry = yield* Effect.fromResult(
            TimeEntry.create(scope, command)
          );
          return yield* timeTrackingRepo.insertTimeEntry({
            scope,
            timeEntry,
          });
        }),
      update: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeRecord = yield* timeTrackingRepo.get({
            scope,
            timeRecordId: command.timeRecordId,
          });
          if (Timer.is(timeRecord)) {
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
          yield* Effect.fromResult(TimeEntry.update(timeRecord, command.patch));
          return yield* timeTrackingRepo.updateTimeEntry({
            scope,
            timeRecordId: command.timeRecordId,
            patch: command.patch,
          });
        }),
      delete: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeRecord = yield* timeTrackingRepo.get({
            scope,
            timeRecordId: command.timeRecordId,
          });
          if (Timer.is(timeRecord)) {
            return yield* Effect.fail(
              new ExpectedTimeEntryError({
                timeRecordId: command.timeRecordId,
              })
            );
          }
          return yield* timeTrackingRepo.deleteTimeEntry({
            scope,
            timeRecordId: command.timeRecordId,
          });
        }),
    });
  });

  static readonly layer = Layer.effect(
    TimeTrackingCommands,
    TimeTrackingCommands.make
  );
}
