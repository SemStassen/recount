import type { ActivityId, ProjectId, TimeEntryId } from "@recount/kernel";
import {
  AuthorizationError,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type { ActivityNotFoundError } from "#activity";
import { ActivityLookupRepository } from "#activity";
import type { ProjectNotFoundError } from "#project";
import { ProjectLookupRepository } from "#project";

import type { SplitTimeEntryCommand } from "./commands.ts";
import { TimeTrackingPolicy } from "./policy.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import {
  createCompletedTimeEntry,
  mergeCompletedTimeEntries,
  splitCompletedTimeEntry,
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
    : Effect.die(new Error("Expected persisted Timer"));

const expectCompletedTimeEntry = (timeEntry: TimeEntry) =>
  isCompletedTimeEntry(timeEntry)
    ? Effect.succeed(timeEntry)
    : Effect.die(new Error("Expected persisted Time Entry"));

interface TimeTrackingOperationsShape {
  readonly startTimer: (
    input: Pick<Timer, "id" | "projectId" | "activityId" | "startedAt">
  ) => Effect.Effect<
    Timer,
    | TimerAlreadyRunningError
    | ProjectNotFoundError
    | ActivityNotFoundError
    | ActivityNotAssignableError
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
  >;
  readonly deleteTimeEntry: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<void, TimeEntryNotFoundError | AuthorizationError>;
  /** One write: the entry ends at `at` and a new entry with its fields covers the rest. */
  readonly splitCompletedTimeEntry: (
    input: Pick<SplitTimeEntryCommand, "id" | "at" | "secondId">
  ) => Effect.Effect<
    readonly [CompletedTimeEntry, CompletedTimeEntry],
    | TimeEntryNotFoundError
    | CompletedTimeEntryExpectedError
    | InvalidTimeEntryIntervalError
    | AuthorizationError
  >;
  /** One write: the earlier entry grows to cover both and the later one is deleted. */
  readonly mergeCompletedTimeEntries: (
    timeEntryId: TimeEntryId,
    otherTimeEntryId: TimeEntryId
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | CompletedTimeEntryExpectedError
    | AuthorizationError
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

      const timeEntryRepository = yield* TimeEntryRepository;
      const activityLookup = yield* ActivityLookupRepository;
      const projectLookup = yield* ProjectLookupRepository;
      const transaction = yield* Transaction;

      const checkProjectAssignment = (projectId: ProjectId) =>
        projectLookup.getById(projectId).pipe(Effect.asVoid);

      const checkActivityAssignment = (activityId: ActivityId) =>
        Effect.gen(function* () {
          const activity = yield* activityLookup.getById(activityId);

          if (activity.archivedAt !== null) {
            return yield* new ActivityNotAssignableError({
              activityId: activity.id,
            });
          }

          return yield* Effect.void;
        });

      const requireTimeEntry = (timeEntryId: TimeEntryId) =>
        Effect.gen(function* () {
          const row = yield* timeEntryRepository
            .findByIdForUpdate(timeEntryId)
            .pipe(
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
                const maybeRow = yield* timeEntryRepository.findActiveTimer(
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

                return yield* timeEntryRepository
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
                      const maybeRow =
                        yield* timeEntryRepository.findActiveTimer(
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

                return yield* timeEntryRepository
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

              return yield* timeEntryRepository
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

              return yield* timeEntryRepository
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

                yield* timeEntryRepository.delete(timeEntryToRow(timeEntry));

                return yield* Effect.void;
              })
            );
          }
        ),
        splitCompletedTimeEntry: Effect.fn(
          "TimeTrackingOperations.splitCompletedTimeEntry"
        )(function* ({ id, at, secondId }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const completedTimeEntry = yield* requireCompletedTimeEntry(id);

              if (
                !TimeTrackingPolicy.canUpdateTimeEntry(
                  workspaceActor,
                  completedTimeEntry
                )
              ) {
                return yield* new AuthorizationError();
              }

              const [first, second] = yield* splitCompletedTimeEntry(
                completedTimeEntry,
                at,
                secondId
              );

              return [
                yield* timeEntryRepository
                  .update(timeEntryToRow(first))
                  .pipe(
                    Effect.map(timeEntryFromRow),
                    Effect.flatMap(expectCompletedTimeEntry)
                  ),
                yield* timeEntryRepository
                  .insert(timeEntryToRow(second))
                  .pipe(
                    Effect.map(timeEntryFromRow),
                    Effect.flatMap(expectCompletedTimeEntry)
                  ),
              ] as const;
            })
          );
        }),
        mergeCompletedTimeEntries: Effect.fn(
          "TimeTrackingOperations.mergeCompletedTimeEntries"
        )(function* (timeEntryId, otherTimeEntryId) {
          return yield* transaction.run(
            Effect.gen(function* () {
              // Lock in a fixed order so two opposite merges cannot deadlock.
              const [lowerId, higherId] =
                timeEntryId < otherTimeEntryId
                  ? [timeEntryId, otherTimeEntryId]
                  : [otherTimeEntryId, timeEntryId];

              const lower = yield* requireCompletedTimeEntry(lowerId);
              const higher = yield* requireCompletedTimeEntry(higherId);

              if (
                !TimeTrackingPolicy.canUpdateTimeEntry(workspaceActor, lower) ||
                !TimeTrackingPolicy.canUpdateTimeEntry(workspaceActor, higher)
              ) {
                return yield* new AuthorizationError();
              }

              const merged = mergeCompletedTimeEntries(lower, higher);
              const removed = merged.id === lower.id ? higher : lower;

              yield* timeEntryRepository.delete(timeEntryToRow(removed));

              return yield* timeEntryRepository
                .update(timeEntryToRow(merged))
                .pipe(
                  Effect.map(timeEntryFromRow),
                  Effect.flatMap(expectCompletedTimeEntry)
                );
            })
          );
        }),
      });
    })
  );
}
