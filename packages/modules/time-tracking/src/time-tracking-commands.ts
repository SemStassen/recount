import { RepositoryError, TimeRecordId } from "@recount/kernel";
import { ProjectAssignments } from "@recount/project";
import type { ProjectNotFoundError } from "@recount/project";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";

import {
  createTimeEntry,
  TimeEntryCreate,
  TimeEntryUpdate,
  updateTimeEntry,
} from "./time-record/time-entry";
import type { TimeEntry } from "./time-record/time-entry";
import { isTimeEntry, isTimer } from "./time-record/time-record";
import type { TimeRecord, TimeRecordScope } from "./time-record/time-record";
import { startTimer, stopTimer, TimerStart } from "./time-record/timer";
import type { Timer } from "./time-record/timer";
import {
  TimeEntryExpectedError,
  TimeRecordNotFoundError,
  TimerAlreadyRunningError,
} from "./time-tracking-errors";
import { TimeTrackingRepository } from "./time-tracking-repository.service";

export const StartTimer = {
  Input: Schema.Struct({
    id: Schema.optionalKey(TimeRecordId),
    projectId: TimerStart.fields.projectId,
    startedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: TimerStart,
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
    startedAt: TimeEntryCreate.fields.startedAt,
    stoppedAt: TimeEntryCreate.fields.stoppedAt,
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

const expectPersistedTimer = (timeRecord: TimeRecord) =>
  isTimer(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(
        new RepositoryError.Unexpected({ cause: "Expected persisted Timer" })
      );

const expectPersistedTimeEntry = (timeRecord: TimeRecord) =>
  isTimeEntry(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(
        new RepositoryError.Unexpected({
          cause: "Expected persisted Time Entry",
        })
      );

interface TimeTrackingCommandsShape {
  readonly startTimer: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof StartTimer.Command.Type;
  }) => Effect.Effect<
    Timer,
    ProjectNotFoundError | TimerAlreadyRunningError | RepositoryError.Unexpected
  >;
  readonly stopTimer: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof StopTimer.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    Schema.SchemaError | TimeRecordNotFoundError | RepositoryError.Unexpected
  >;
  readonly createTimeEntry: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof CreateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    ProjectNotFoundError | Schema.SchemaError | RepositoryError.Unexpected
  >;
  readonly updateTimeEntry: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof UpdateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    | TimeEntryExpectedError
    | ProjectNotFoundError
    | Schema.SchemaError
    | TimeRecordNotFoundError
    | RepositoryError.Unexpected
  >;
  readonly deleteTimeEntry: (params: {
    readonly scope: TimeRecordScope;
    readonly command: typeof DeleteTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    | TimeEntryExpectedError
    | TimeRecordNotFoundError
    | RepositoryError.Unexpected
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
      const projectAssignments = yield* ProjectAssignments;

      function requireProjectAssignment(
        scope: TimeRecordScope,
        projectId: TimeRecord["projectId"] | undefined
      ) {
        if (projectId === null || projectId === undefined) {
          return Effect.void;
        }

        return projectAssignments.require({
          scope: { workspaceId: scope.workspaceId },
          projectId,
        });
      }

      const requireTimeRecord = (params: {
        readonly scope: TimeRecordScope;
        readonly timeRecordId: TimeRecord["id"];
      }) =>
        timeTrackingRepo.findById(params).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () =>
                Effect.fail(
                  new TimeRecordNotFoundError({
                    timeRecordId: params.timeRecordId,
                  })
                ),
              onSome: Effect.succeed,
            })
          )
        );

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

          yield* requireProjectAssignment(scope, command.projectId);

          return yield* timeTrackingRepo
            .insert({
              scope,
              timeRecord: startTimer(scope, command),
            })
            .pipe(Effect.flatMap(expectPersistedTimer));
        }),
        stopTimer: Effect.fn("TimeTrackingCommands.stopTimer")(function* ({
          scope,
          command,
        }) {
          const timeRecord = yield* requireTimeRecord({
            scope,
            timeRecordId: command.timeRecordId,
          });

          if (isTimeEntry(timeRecord)) {
            return timeRecord;
          }

          const timeEntry = yield* stopTimer(timeRecord, command.stoppedAt);

          return yield* timeTrackingRepo
            .update({
              scope,
              timeRecord: timeEntry,
            })
            .pipe(Effect.flatMap(expectPersistedTimeEntry));
        }),
        createTimeEntry: Effect.fn("TimeTrackingCommands.createTimeEntry")(
          function* ({ scope, command }) {
            const timeEntry = yield* createTimeEntry(scope, command);
            yield* requireProjectAssignment(scope, timeEntry.projectId);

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
            const timeRecord = yield* requireTimeRecord({
              scope,
              timeRecordId: command.timeRecordId,
            });

            if (isTimer(timeRecord)) {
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

            if (command.patch.projectId !== undefined) {
              yield* requireProjectAssignment(scope, command.patch.projectId);
            }

            const updated = yield* updateTimeEntry(timeRecord, command.patch);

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
            const timeRecord = yield* requireTimeRecord({
              scope,
              timeRecordId: command.timeRecordId,
            });

            if (isTimer(timeRecord)) {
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
