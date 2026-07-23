import { RepositoryError, TimeRecordId } from "@recount/core";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";

import { TimeEntry } from "./time-record/time-entry";
import { TimeRecord } from "./time-record/time-record";
import { Timer } from "./time-record/timer";
import type { TimeRecordNotFoundError } from "./time-tracking-errors";
import {
  TimeEntryExpectedError,
  TimerAlreadyRunningError,
} from "./time-tracking-errors";
import { TimeTrackingRepository } from "./time-tracking-repository.service";

export const StartTimer = {
  Input: Schema.Struct({
    id: Schema.optionalKey(TimeRecordId),
    projectId: Timer.Start.fields.projectId,
    startedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: Timer.Start,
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
    projectId: TimeEntry.Create.fields.projectId,
    startedAt: TimeEntry.Create.fields.startedAt,
    stoppedAt: TimeEntry.Create.fields.stoppedAt,
  }),
  Command: TimeEntry.Create,
} as const;

export const UpdateTimeEntry = {
  Command: Schema.Struct({
    timeRecordId: TimeRecordId,
    patch: TimeEntry.Update,
  }),
} as const;

export const DeleteTimeEntry = {
  Command: Schema.Struct({ timeRecordId: TimeRecordId }),
} as const;

const expectPersistedTimer = (timeRecord: TimeRecord.Type) =>
  TimeRecord.isTimer(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(new RepositoryError({ cause: "Expected persisted Timer" }));

const expectPersistedTimeEntry = (timeRecord: TimeRecord.Type) =>
  TimeRecord.isTimeEntry(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(
        new RepositoryError({ cause: "Expected persisted Time Entry" })
      );

interface TimeTrackingCommandsShape {
  readonly startTimer: (params: {
    readonly scope: TimeRecord.Scope;
    readonly command: typeof StartTimer.Command.Type;
  }) => Effect.Effect<Timer.Type, TimerAlreadyRunningError | RepositoryError>;
  readonly stopTimer: (params: {
    readonly scope: TimeRecord.Scope;
    readonly command: typeof StopTimer.Command.Type;
  }) => Effect.Effect<
    TimeEntry.Type,
    Schema.SchemaError | TimeRecordNotFoundError | RepositoryError
  >;
  readonly createTimeEntry: (params: {
    readonly scope: TimeRecord.Scope;
    readonly command: typeof CreateTimeEntry.Command.Type;
  }) => Effect.Effect<TimeEntry.Type, Schema.SchemaError | RepositoryError>;
  readonly updateTimeEntry: (params: {
    readonly scope: TimeRecord.Scope;
    readonly command: typeof UpdateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry.Type,
    | TimeEntryExpectedError
    | Schema.SchemaError
    | TimeRecordNotFoundError
    | RepositoryError
  >;
  readonly deleteTimeEntry: (params: {
    readonly scope: TimeRecord.Scope;
    readonly command: typeof DeleteTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry.Type,
    TimeEntryExpectedError | TimeRecordNotFoundError | RepositoryError
  >;
}

export class TimeTrackingCommands extends Context.Service<
  TimeTrackingCommands,
  TimeTrackingCommandsShape
>()("@recount/time-tracking/TimeTrackingCommands") {
  static readonly layer = Layer.effect(
    TimeTrackingCommands,
    Effect.gen(function* () {
      const timeTrackingRepo = yield* TimeTrackingRepository;

      return TimeTrackingCommands.of({
        startTimer: Effect.fn("TimeTrackingCommands.startTimer")(function* ({
          scope,
          command,
        }) {
          const running = yield* timeTrackingRepo.findTimer({ scope });

          if (Option.isSome(running)) {
            return yield* Effect.fail(
              new TimerAlreadyRunningError({
                workspaceMemberId: scope.workspaceMemberId,
                runningTimeRecordId: running.value.id,
              })
            );
          }

          return yield* timeTrackingRepo
            .insert({
              scope,
              timeRecord: Timer.start(scope, command),
            })
            .pipe(Effect.flatMap(expectPersistedTimer));
        }),
        stopTimer: Effect.fn("TimeTrackingCommands.stopTimer")(function* ({
          scope,
          command,
        }) {
          const timeRecord = yield* timeTrackingRepo.get({
            scope,
            timeRecordId: command.timeRecordId,
          });

          if (TimeRecord.isTimeEntry(timeRecord)) {
            return timeRecord;
          }

          const timeEntry = yield* Timer.stop(timeRecord, command.stoppedAt);

          return yield* timeTrackingRepo
            .update({
              scope,
              timeRecord: timeEntry,
            })
            .pipe(Effect.flatMap(expectPersistedTimeEntry));
        }),
        createTimeEntry: Effect.fn("TimeTrackingCommands.createTimeEntry")(
          function* ({ scope, command }) {
            const timeEntry = yield* TimeEntry.create(scope, command);

            return yield* timeTrackingRepo
              .insert({
                scope,
                timeRecord: timeEntry,
              })
              .pipe(Effect.flatMap(expectPersistedTimeEntry));
          }
        ),
        updateTimeEntry: Effect.fn("TimeTrackingCommands.updateTimeEntry")(
          function* ({ scope, command }) {
            const timeRecord = yield* timeTrackingRepo.get({
              scope,
              timeRecordId: command.timeRecordId,
            });

            if (TimeRecord.isTimer(timeRecord)) {
              return yield* Effect.fail(
                new TimeEntryExpectedError({
                  timeRecordId: command.timeRecordId,
                })
              );
            }

            if (
              Object.values(command.patch).every((value) => value === undefined)
            ) {
              return timeRecord;
            }

            const updated = yield* TimeEntry.update(timeRecord, command.patch);

            return yield* timeTrackingRepo
              .update({
                scope,
                timeRecord: updated,
              })
              .pipe(Effect.flatMap(expectPersistedTimeEntry));
          }
        ),
        deleteTimeEntry: Effect.fn("TimeTrackingCommands.deleteTimeEntry")(
          function* ({ scope, command }) {
            const timeRecord = yield* timeTrackingRepo.get({
              scope,
              timeRecordId: command.timeRecordId,
            });

            if (TimeRecord.isTimer(timeRecord)) {
              return yield* Effect.fail(
                new TimeEntryExpectedError({
                  timeRecordId: command.timeRecordId,
                })
              );
            }

            return yield* timeTrackingRepo
              .delete({
                scope,
                timeRecord,
              })
              .pipe(Effect.flatMap(expectPersistedTimeEntry));
          }
        ),
      });
    })
  );
}
