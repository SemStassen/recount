import type {
  ActivityId,
  TimeEntryId,
  TransactionError,
} from "@recount/kernel";
import {
  AuthorizationError,
  RepositoryError,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ActivityNotFoundError, ActivityRepository } from "#activity/index.ts";

import type {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "./commands.ts";
import { TimeTrackingPolicy } from "./policy.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import {
  createCompletedTimeEntry,
  updateCompletedTimeEntry,
} from "./time-entry/completed-time-entry.ts";
import {
  timeEntryFromRow,
  timeEntryToRow,
} from "./time-entry/time-entry-row.ts";
import { isCompletedTimeEntry, isTimer } from "./time-entry/time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import { stopTimer, Timer } from "./time-entry/timer.ts";
import type { InvalidTimeEntryIntervalError } from "./time-tracking-errors.ts";
import {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  NoActiveTimerError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "./time-tracking-errors.ts";

const expectTimer = (timeEntry: TimeEntry) =>
  isTimer(timeEntry)
    ? Effect.succeed(timeEntry)
    : Effect.fail(
        new RepositoryError.Unexpected({ cause: "Expected persisted Timer" })
      );

const expectCompletedTimeEntry = (timeEntry: TimeEntry) =>
  isCompletedTimeEntry(timeEntry)
    ? Effect.succeed(timeEntry)
    : Effect.fail(
        new RepositoryError.Unexpected({
          cause: "Expected persisted Time Entry",
        })
      );

interface TimeTrackingCommandHandlersShape {
  readonly startTimer: (
    command: StartTimerCommand
  ) => Effect.Effect<
    Timer,
    | TimerAlreadyRunningError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly stopTimer: (
    command: StopTimerCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | TimerExpectedError
    | NoActiveTimerError
    | InvalidTimeEntryIntervalError
    | AuthorizationError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly createCompletedTimeEntry: (
    command: CreateCompletedTimeEntryCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly updateCompletedTimeEntry: (
    command: UpdateCompletedTimeEntryCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | CompletedTimeEntryExpectedError
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | AuthorizationError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly deleteTimeEntry: (
    command: DeleteTimeEntryCommand
  ) => Effect.Effect<
    void,
    | TimeEntryNotFoundError
    | AuthorizationError
    | RepositoryError.Unexpected
    | TransactionError
  >;
}

export class TimeTrackingCommandHandlers extends Context.Service<
  TimeTrackingCommandHandlers,
  TimeTrackingCommandHandlersShape
>()("@recount/time-tracking/TimeTrackingCommandHandlers") {
  static readonly layer = Layer.effect(
    TimeTrackingCommandHandlers,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const timeEntryRepo = yield* TimeEntryRepository;
      const activityRepo = yield* ActivityRepository;
      const transaction = yield* Transaction;

      const checkActivityAssignment = (activityId: ActivityId) =>
        Effect.gen(function* () {
          const activity = yield* Option.match(
            yield* activityRepo.findById(activityId),
            {
              onNone: () =>
                Effect.fail(new ActivityNotFoundError({ activityId })),
              onSome: Effect.succeed,
            }
          );

          if (activity.archivedAt !== null) {
            return yield* new ActivityNotAssignableError({
              activityId: activity.id,
            });
          }

          return yield* Effect.void;
        });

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

      return TimeTrackingCommandHandlers.of({
        startTimer: Effect.fn("TimeTrackingCommandHandlers.startTimer")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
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

                if (command.activityId !== null) {
                  yield* checkActivityAssignment(command.activityId);
                }

                const timer = Timer.make({
                  ...command,
                  workspaceMemberId: workspaceActor.workspaceMemberId,
                });

                return yield* timeEntryRepo
                  .insert(timeEntryToRow(timer))
                  .pipe(
                    Effect.map(timeEntryFromRow),
                    Effect.flatMap(expectTimer)
                  );
              })
            );
          }
        ),
        stopTimer: Effect.fn("TimeTrackingCommandHandlers.stopTimer")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const timer = command.id
                  ? yield* requireTimer(command.id)
                  : yield* Effect.gen(function* () {
                      const maybeRow = yield* timeEntryRepo.findActiveTimer(
                        workspaceActor.workspaceMemberId
                      );

                      if (Option.isNone(maybeRow)) {
                        return yield* Effect.fail(
                          new NoActiveTimerError({
                            workspaceMemberId: workspaceActor.workspaceMemberId,
                          })
                        );
                      }

                      return yield* expectTimer(
                        timeEntryFromRow(maybeRow.value)
                      );
                    });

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
                    Effect.flatMap(expectCompletedTimeEntry)
                  );
              })
            );
          }
        ),
        createCompletedTimeEntry: Effect.fn(
          "TimeTrackingCommandHandlers.createCompletedTimeEntry"
        )(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const completedTimeEntry = yield* createCompletedTimeEntry({
                ...command,
                workspaceMemberId: workspaceActor.workspaceMemberId,
              });

              if (completedTimeEntry.activityId !== null) {
                yield* checkActivityAssignment(completedTimeEntry.activityId);
              }

              return yield* timeEntryRepo
                .insert(timeEntryToRow(completedTimeEntry))
                .pipe(
                  Effect.map(timeEntryFromRow),
                  Effect.flatMap(expectCompletedTimeEntry)
                );
            })
          );
        }),
        updateCompletedTimeEntry: Effect.fn(
          "TimeTrackingCommandHandlers.updateCompletedTimeEntry"
        )(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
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

              // Existing links remain valid after an activity is archived.
              if (
                updated.activityId !== null &&
                updated.activityId !== completedTimeEntry.activityId
              ) {
                yield* checkActivityAssignment(updated.activityId);
              }

              return yield* timeEntryRepo
                .update(timeEntryToRow(updated))
                .pipe(
                  Effect.map(timeEntryFromRow),
                  Effect.flatMap(expectCompletedTimeEntry)
                );
            })
          );
        }),
        deleteTimeEntry: Effect.fn(
          "TimeTrackingCommandHandlers.deleteTimeEntry"
        )(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const timeEntry = yield* requireTimeEntry(command.id);

              if (
                !TimeTrackingPolicy.canDeleteTimeEntry(
                  workspaceActor,
                  timeEntry
                )
              ) {
                return yield* new AuthorizationError();
              }

              yield* timeEntryRepo.delete(timeEntryToRow(timeEntry));

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
