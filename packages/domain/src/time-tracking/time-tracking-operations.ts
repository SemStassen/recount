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
    command: StartTimerCommand
  ) => Effect.Effect<
    Timer,
    | TimerAlreadyRunningError
    | ProjectNotFoundError
    | ProjectNotAssignableError
    | ActivityNotFoundError
    | ActivityNotAssignableError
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
  >;
  readonly createCompletedTimeEntry: (
    command: CreateCompletedTimeEntryCommand
  ) => Effect.Effect<
    CompletedTimeEntry,
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | ProjectNotFoundError
    | ProjectNotAssignableError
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
    | ProjectNotFoundError
    | ProjectNotAssignableError
  >;
  readonly deleteTimeEntry: (
    command: DeleteTimeEntryCommand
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
      const transaction = yield* Transaction;

      const checkProjectAssignment = Effect.fnUntraced(function* (
        projectId: ProjectId
      ) {
        const project = yield* projectLookup.getById(projectId);

        if (project.archivedAt !== null) {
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
        const row = yield* timeEntryRepository.findById(timeEntryId).pipe(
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
                  id: input.id,
                  projectId: input.projectId,
                  activityId: input.activityId,
                  startedAt: input.startedAt,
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
        stopTimer: Effect.fn("TimeTrackingOperations.stopTimer")(function* ({
          id: timeEntryId,
          stoppedAt,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const timer = timeEntryId
                ? yield* requireTimer(timeEntryId)
                : yield* Effect.gen(function* () {
                    const maybeRow = yield* timeEntryRepository.findActiveTimer(
                      workspaceActor.workspaceMemberId
                    );

                    if (Option.isNone(maybeRow)) {
                      return yield* new NoActiveTimerError({
                        workspaceMemberId: workspaceActor.workspaceMemberId,
                      });
                    }

                    return yield* expectTimer(timeEntryFromRow(maybeRow.value));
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
        }),
        createCompletedTimeEntry: Effect.fn(
          "TimeTrackingOperations.createCompletedTimeEntry"
        )(function* (input) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const completedTimeEntry = yield* makeCompletedTimeEntry({
                id: input.id,
                projectId: input.projectId,
                activityId: input.activityId,
                startedAt: input.startedAt,
                stoppedAt: input.stoppedAt,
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
        )(function* ({ id: timeEntryId, patch }) {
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

              // Existing links stay valid after a Project or Activity is archived.
              if (
                updated.projectId !== null &&
                updated.projectId !== completedTimeEntry.projectId
              ) {
                yield* checkProjectAssignment(updated.projectId);
              }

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
          function* ({ id: timeEntryId }) {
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
