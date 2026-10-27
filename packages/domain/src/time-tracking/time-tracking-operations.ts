import type { ActivityId, ProjectId, TimeEntryId } from "@recount/kernel";
import {
  AuthorizationError,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type { ActivityNotFoundError } from "#activity";
import { ActivityLookupRepository } from "#activity";
import { ClientLookupRepository } from "#client";
import type { ProjectNotFoundError } from "#project";
import { ProjectLookupRepository } from "#project";

import { TimeTrackingPolicy } from "./policy.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import {
  makeCompletedTimeEntry,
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
  ProjectNotAssignableError,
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
    | ProjectNotAssignableError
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
    | ProjectNotAssignableError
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
    | ProjectNotAssignableError
  >;
  readonly deleteTimeEntry: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<void, TimeEntryNotFoundError | AuthorizationError>;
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
      const clientLookup = yield* ClientLookupRepository;
      const transaction = yield* Transaction;

      // A Project is archived for new work when it or its Client is archived.
      const checkProjectAssignment = Effect.fnUntraced(function* (
        projectId: ProjectId
      ) {
        const project = yield* projectLookup.getById(projectId);

        const client =
          project.clientId === null
            ? null
            : yield* clientLookup.getById(project.clientId).pipe(Effect.orDie);

        if (project.archivedAt !== null || client?.archivedAt) {
          return yield* new ProjectNotAssignableError({
            projectId: project.id,
          });
        }

        return yield* Effect.void;
      });

      const checkActivityAssignment = Effect.fnUntraced(function* (
        activityId: ActivityId
      ) {
        const activity = yield* activityLookup.getById(activityId);

        if (activity.archivedAt !== null) {
          return yield* new ActivityNotAssignableError({
            activityId: activity.id,
          });
        }

        return yield* Effect.void;
      });

      const requireTimeEntry = Effect.fnUntraced(function* (
        timeEntryId: TimeEntryId
      ) {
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

      const requireCompletedTimeEntry = Effect.fnUntraced(function* (
        timeEntryId: TimeEntryId
      ) {
        const timeEntry = yield* requireTimeEntry(timeEntryId);

        if (!isCompletedTimeEntry(timeEntry)) {
          return yield* new CompletedTimeEntryExpectedError({
            timeEntryId,
          });
        }

        return timeEntry;
      });

      const requireTimer = Effect.fnUntraced(function* (
        timeEntryId: TimeEntryId
      ) {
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
              const completedTimeEntry = yield* makeCompletedTimeEntry({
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

              // Existing links remain valid after a project is archived.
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
      });
    })
  );
}
