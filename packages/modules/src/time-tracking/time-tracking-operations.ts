import type {
  ActivityId,
  ProjectId,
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

import { ActivityNotFoundError, ActivityRepository } from "#activity";
import { ProjectNotFoundError, ProjectRepository } from "#project";

import { TimeTrackingPolicy } from "./policy.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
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

interface TimeTrackingOperationsShape {
  readonly startTimer: (
    input: Pick<Timer, "id" | "projectId" | "activityId" | "startedAt">
  ) => Effect.Effect<
    Timer,
    | TimerAlreadyRunningError
    | ProjectNotFoundError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly stopTimer: (
    timeEntryId: TimeEntryId | undefined,
    stoppedAt: CompletedTimeEntry["stoppedAt"]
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
    input: Pick<
      CompletedTimeEntry,
      "id" | "projectId" | "activityId" | "startedAt" | "stoppedAt"
    >
  ) => Effect.Effect<
    CompletedTimeEntry,
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | ProjectNotFoundError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly updateCompletedTimeEntry: (
    timeEntryId: TimeEntryId,
    patch: CompletedTimeEntryPatch
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | CompletedTimeEntryExpectedError
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | AuthorizationError
    | ProjectNotFoundError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly deleteTimeEntry: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<
    void,
    | TimeEntryNotFoundError
    | AuthorizationError
    | RepositoryError.Unexpected
    | TransactionError
  >;
}

export class TimeTrackingOperations extends Context.Service<
  TimeTrackingOperations,
  TimeTrackingOperationsShape
>()("@recount/time-tracking/TimeTrackingOperations") {
  static readonly layer = Layer.effect(
    TimeTrackingOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const timeEntryRepo = yield* TimeEntryRepository;
      const activityRepo = yield* ActivityRepository;
      const projectRepo = yield* ProjectRepository;
      const transaction = yield* Transaction;

      const checkProjectAssignment = (projectId: ProjectId) =>
        projectRepo.findById(projectId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () =>
                Effect.fail(new ProjectNotFoundError({ projectId })),
              onSome: () => Effect.void,
            })
          )
        );

      const checkActivityAssignment = (activityId: ActivityId) =>
        Effect.gen(function* () {
          const activity = yield* activityRepo.findById(activityId).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () =>
                  Effect.fail(new ActivityNotFoundError({ activityId })),
                onSome: Effect.succeed,
              })
            )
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

      return TimeTrackingOperations.of({
        startTimer: Effect.fn("TimeTrackingOperations.startTimer")(
          function* (input) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const maybeRow = yield* timeEntryRepo.findActiveTimer(
                  workspaceActor.workspaceMemberId
                );

                if (Option.isSome(maybeRow)) {
                  return yield* new TimerAlreadyRunningError({
                    workspaceMemberId: workspaceActor.workspaceMemberId,
                    timerId: maybeRow.value.id,
                  });
                }

                if (input.projectId !== null) {
                  yield* checkProjectAssignment(input.projectId);
                }

                if (input.activityId !== null) {
                  yield* checkActivityAssignment(input.activityId);
                }

                const timer = Timer.make({
                  ...input,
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
        stopTimer: Effect.fn("TimeTrackingOperations.stopTimer")(
          function* (timeEntryId, stoppedAt) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const timer = timeEntryId
                  ? yield* requireTimer(timeEntryId)
                  : yield* Effect.gen(function* () {
                      const maybeRow = yield* timeEntryRepo.findActiveTimer(
                        workspaceActor.workspaceMemberId
                      );

                      if (Option.isNone(maybeRow)) {
                        return yield* new NoActiveTimerError({
                          workspaceMemberId: workspaceActor.workspaceMemberId,
                        });
                      }

                      return yield* expectTimer(
                        timeEntryFromRow(maybeRow.value)
                      );
                    });

                if (!TimeTrackingPolicy.canStopTimer(workspaceActor, timer)) {
                  return yield* new AuthorizationError();
                }

                const completedTimeEntry = yield* stopTimer(timer, stoppedAt);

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
          "TimeTrackingOperations.createCompletedTimeEntry"
        )(function* (input) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const completedTimeEntry = yield* createCompletedTimeEntry({
                ...input,
                workspaceMemberId: workspaceActor.workspaceMemberId,
              });

              if (completedTimeEntry.projectId !== null) {
                yield* checkProjectAssignment(completedTimeEntry.projectId);
              }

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
          "TimeTrackingOperations.updateCompletedTimeEntry"
        )(function* (timeEntryId, patch) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const completedTimeEntry =
                yield* requireCompletedTimeEntry(timeEntryId);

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
                patch
              );

              if (
                updated.projectId !== null &&
                updated.projectId !== completedTimeEntry.projectId
              ) {
                yield* checkProjectAssignment(updated.projectId);
              }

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
        deleteTimeEntry: Effect.fn("TimeTrackingOperations.deleteTimeEntry")(
          function* (timeEntryId) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const timeEntry = yield* requireTimeEntry(timeEntryId);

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
          }
        ),
      });
    })
  );
}
