import {
  AuthorizationError,
  RepositoryError,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";

import { TimeTrackingPolicy } from "./policy.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
  makeCompletedTimeEntry,
  updateCompletedTimeEntry,
} from "./time-entry/completed-time-entry.ts";
import { GeneratedTimeEntryId } from "./time-entry/shared.ts";
import {
  timeEntryFromRow,
  timeEntryToRow,
} from "./time-entry/time-entry-row.ts";
import { isCompletedTimeEntry, isTimer } from "./time-entry/time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import { stopTimer, Timer } from "./time-entry/timer.ts";
import type { InvalidTimeEntryIntervalError } from "./time-tracking-errors.ts";
import {
  CompletedTimeEntryExpectedError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "./time-tracking-errors.ts";

export const StartTimerCommand = Schema.Struct({
  id: GeneratedTimeEntryId,
  projectId: Timer.fields.projectId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: Timer.fields.startedAt.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});
export type StartTimerCommand = typeof StartTimerCommand.Type;

export const StopTimerCommand = Schema.Struct({
  id: TimeEntryId,
  stoppedAt: CompletedTimeEntry.fields.stoppedAt.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});
export type StopTimerCommand = typeof StopTimerCommand.Type;

export const CreateCompletedTimeEntryCommand = Schema.Struct({
  id: GeneratedTimeEntryId,
  projectId: CompletedTimeEntry.fields.projectId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: CompletedTimeEntry.fields.startedAt,
  stoppedAt: CompletedTimeEntry.fields.stoppedAt,
});
export type CreateCompletedTimeEntryCommand =
  typeof CreateCompletedTimeEntryCommand.Type;

export const UpdateCompletedTimeEntryCommand = Schema.Struct({
  id: TimeEntryId,
  patch: CompletedTimeEntryPatch,
});
export type UpdateCompletedTimeEntryCommand =
  typeof UpdateCompletedTimeEntryCommand.Type;

export const DeleteTimeEntryCommand = Schema.Struct({
  id: TimeEntryId,
});
export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;

const expectPersistedTimer = (timeEntry: TimeEntry) =>
  isTimer(timeEntry)
    ? Effect.succeed(timeEntry)
    : Effect.fail(
        new RepositoryError.Unexpected({ cause: "Expected persisted Timer" })
      );

const expectPersistedCompletedTimeEntry = (timeEntry: TimeEntry) =>
  isCompletedTimeEntry(timeEntry)
    ? Effect.succeed(timeEntry)
    : Effect.fail(
        new RepositoryError.Unexpected({
          cause: "Expected persisted Time Entry",
        })
      );

interface TimeTrackingCommandsShape {
  readonly startTimer: (
    command: StartTimerCommand
  ) => Effect.Effect<
    Timer,
    TimerAlreadyRunningError | RepositoryError.Unexpected
  >;
  readonly stopTimer: (
    command: StopTimerCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | TimerExpectedError
    | InvalidTimeEntryIntervalError
    | AuthorizationError
    | RepositoryError.Unexpected
  >;
  readonly createCompletedTimeEntry: (
    command: CreateCompletedTimeEntryCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    InvalidTimeEntryIntervalError | RepositoryError.Unexpected
  >;
  readonly updateCompletedTimeEntry: (
    command: UpdateCompletedTimeEntryCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | CompletedTimeEntryExpectedError
    | InvalidTimeEntryIntervalError
    | AuthorizationError
    | RepositoryError.Unexpected
  >;
  readonly deleteTimeEntry: (
    command: DeleteTimeEntryCommand
  ) => Effect.Effect<
    void,
    TimeEntryNotFoundError | AuthorizationError | RepositoryError.Unexpected
  >;
}

export class TimeTrackingCommands extends Context.Service<
  TimeTrackingCommands,
  TimeTrackingCommandsShape
>()("@recount/time-tracking/TimeTrackingCommands") {
  static readonly layer = Layer.effect(
    TimeTrackingCommands,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const timeEntryRepo = yield* TimeEntryRepository;

      const requireTimeEntry = (timeEntryId: TimeEntryId) =>
        Effect.gen(function* () {
          const row = yield* timeEntryRepo.findByIdForUpdate(timeEntryId).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () =>
                  Effect.fail(
                    new TimeEntryNotFoundError({
                      timeEntryId,
                    })
                  ),
                onSome: Effect.succeed,
              })
            )
          );

          const timeEntry = timeEntryFromRow(row);

          return timeEntry;
        });

      const requireCompletedTimeEntry = (timeEntryId: TimeEntryId) =>
        Effect.gen(function* () {
          const timeEntry = yield* requireTimeEntry(timeEntryId);

          if (!isCompletedTimeEntry(timeEntry)) {
            return yield* new CompletedTimeEntryExpectedError({
              timeEntryId,
            });
          }

          return timeEntry;
        });

      const requireTimer = (timeEntryId: TimeEntryId) =>
        Effect.gen(function* () {
          const timeEntry = yield* requireTimeEntry(timeEntryId);

          if (!isTimer(timeEntry)) {
            return yield* new TimerExpectedError({
              timeEntryId,
            });
          }

          return timeEntry;
        });

      return TimeTrackingCommands.of({
        startTimer: Effect.fn("TimeTrackingCommands.startTimer")(
          function* (command) {
            const maybeRow = yield* timeEntryRepo.findActiveTimer(
              workspaceActor.workspaceMemberId
            );

            if (Option.isSome(maybeRow)) {
              return yield* Effect.fail(
                new TimerAlreadyRunningError({
                  workspaceMemberId: workspaceActor.workspaceMemberId,
                  timerId: maybeRow.value.id,
                })
              );
            }

            const timer = Timer.make({
              ...command,
              workspaceMemberId: workspaceActor.workspaceMemberId,
            });

            return yield* timeEntryRepo
              .insert(timeEntryToRow(timer))
              .pipe(
                Effect.map(timeEntryFromRow),
                Effect.flatMap(expectPersistedTimer)
              );
          }
        ),
        stopTimer: Effect.fn("TimeTrackingCommands.stopTimer")(
          function* (command) {
            const timer = yield* requireTimer(command.id);

            if (!TimeTrackingPolicy.canStopTimer(workspaceActor, timer)) {
              return yield* new AuthorizationError();
            }

            const completedTimeEntry = yield* stopTimer(
              timer,
              command.stoppedAt
            );

            return yield* timeEntryRepo
              .update(timeEntryToRow(completedTimeEntry))
              .pipe(
                Effect.map(timeEntryFromRow),
                Effect.flatMap(expectPersistedCompletedTimeEntry)
              );
          }
        ),
        createCompletedTimeEntry: Effect.fn(
          "TimeTrackingCommands.createCompletedTimeEntry"
        )(function* (command) {
          const completedTimeEntry = yield* makeCompletedTimeEntry({
            ...command,
            workspaceMemberId: workspaceActor.workspaceMemberId,
          });

          return yield* timeEntryRepo
            .insert(timeEntryToRow(completedTimeEntry))
            .pipe(
              Effect.map(timeEntryFromRow),
              Effect.flatMap(expectPersistedCompletedTimeEntry)
            );
        }),
        updateCompletedTimeEntry: Effect.fn(
          "TimeTrackingCommands.updateCompletedTimeEntry"
        )(function* (command) {
          const completedTimeEntry = yield* requireCompletedTimeEntry(
            command.id
          );

          if (
            !TimeTrackingPolicy.canUpdateTimeEntry(
              workspaceActor,
              completedTimeEntry
            )
          ) {
            return yield* new AuthorizationError();
          }

          const updated = yield* updateCompletedTimeEntry(
            completedTimeEntry,
            command.patch
          );

          return yield* timeEntryRepo
            .update(timeEntryToRow(updated))
            .pipe(
              Effect.map(timeEntryFromRow),
              Effect.flatMap(expectPersistedCompletedTimeEntry)
            );
        }),
        deleteTimeEntry: Effect.fn("TimeTrackingCommands.deleteTimeEntry")(
          function* (command) {
            const timeEntry = yield* requireTimeEntry(command.id);

            if (
              !TimeTrackingPolicy.canDeleteTimeEntry(workspaceActor, timeEntry)
            ) {
              return yield* new AuthorizationError();
            }

            yield* timeEntryRepo.delete(timeEntryToRow(timeEntry));

            return yield* Effect.void;
          }
        ),
      });
    })
  );
}
