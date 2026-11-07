import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type {
  ActivityId,
  CommandOperation,
  ProjectId,
  TimeEntryId,
} from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ActivityLookupRepository } from "#activity";
import { ProjectLookupRepository } from "#project";

import {
  CreateCompletedTimeEntryCommand,
  CreateCompletedTimeEntryForMemberCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "./commands.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import {
  makeCompletedTimeEntry,
  updateCompletedTimeEntry,
} from "./time-entry/completed-time-entry.ts";
import {
  canAssignActivity,
  canAssignProject,
  canManageTimeEntry,
  isCompletedTimeEntry,
  isTimer,
} from "./time-entry/time-entry.ts";
import { stopTimer, Timer } from "./time-entry/timer.ts";
import {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  ProjectNotAssignableError,
  TimerAlreadyRunningError,
  TimeEntryNotFoundError,
  TimerExpectedError,
} from "./time-tracking-errors.ts";

interface TimeTrackingOperationsShape {
  readonly startTimer: CommandOperation<typeof StartTimerCommand, Timer>;
  readonly stopTimer: CommandOperation<
    typeof StopTimerCommand,
    CompletedTimeEntry
  >;
  readonly createCompletedTimeEntry: CommandOperation<
    typeof CreateCompletedTimeEntryCommand,
    CompletedTimeEntry
  >;
  readonly createCompletedTimeEntryForMember: CommandOperation<
    typeof CreateCompletedTimeEntryForMemberCommand,
    CompletedTimeEntry
  >;
  readonly updateCompletedTimeEntry: CommandOperation<
    typeof UpdateCompletedTimeEntryCommand,
    CompletedTimeEntry
  >;
  readonly deleteTimeEntry: CommandOperation<
    typeof DeleteTimeEntryCommand,
    void
  >;
}

export class TimeTrackingOperations extends Context.Service<
  TimeTrackingOperations,
  TimeTrackingOperationsShape
>()("@recount/domain/time-tracking/TimeTrackingOperations") {
  static readonly layer = Layer.effect(
    TimeTrackingOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const timeEntryRepository = yield* TimeEntryRepository;
      const activityLookupRepository = yield* ActivityLookupRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const transaction = yield* Transaction;

      const checkProjectAssignment = Effect.fnUntraced(function* (
        projectId: ProjectId
      ) {
        const project = yield* projectLookupRepository.getById(projectId);

        if (!canAssignProject(project)) {
          return yield* new ProjectNotAssignableError({
            projectId: project.id,
          });
        }

        return yield* Effect.void;
      });

      const checkActivityAssignment = Effect.fnUntraced(function* (
        activityId: ActivityId
      ) {
        const activity = yield* activityLookupRepository.getById(activityId);

        if (!canAssignActivity(activity)) {
          return yield* new ActivityNotAssignableError({
            activityId: activity.id,
          });
        }

        return yield* Effect.void;
      });

      // An entry the actor does not manage reads as missing, so a refusal never reveals it exists.
      const getManagedTimeEntry = Effect.fnUntraced(function* (
        timeEntryId: TimeEntryId
      ) {
        const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

        if (!canManageTimeEntry(workspaceActor, timeEntry)) {
          return yield* new TimeEntryNotFoundError({ timeEntryId });
        }

        return timeEntry;
      });

      const getCompletedTimeEntry = Effect.fnUntraced(function* (
        timeEntryId: TimeEntryId
      ) {
        const timeEntry = yield* getManagedTimeEntry(timeEntryId);

        if (!isCompletedTimeEntry(timeEntry)) {
          return yield* new CompletedTimeEntryExpectedError({
            timeEntryId,
          });
        }

        return timeEntry;
      });

      const getTimer = Effect.fnUntraced(function* (timeEntryId: TimeEntryId) {
        const timeEntry = yield* getManagedTimeEntry(timeEntryId);

        if (!isTimer(timeEntry)) {
          return yield* new TimerExpectedError({
            timeEntryId,
          });
        }

        return timeEntry;
      });

      const makeCheckAndInsertCompletedTimeEntry = Effect.fnUntraced(function* (
        timeEntry: Parameters<typeof makeCompletedTimeEntry>[0]
      ) {
        const completedTimeEntry = yield* makeCompletedTimeEntry(timeEntry);

        if (completedTimeEntry.projectId !== null) {
          yield* checkProjectAssignment(completedTimeEntry.projectId);
        }

        if (completedTimeEntry.activityId !== null) {
          yield* checkActivityAssignment(completedTimeEntry.activityId);
        }

        return yield* timeEntryRepository.insertCompletedTimeEntry(
          completedTimeEntry
        );
      });

      return TimeTrackingOperations.of({
        startTimer: makeCommandOperation(
          StartTimerCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.startTimer")(function* ({ input }) {
            const runningTimer = yield* timeEntryRepository.findActiveTimer;

            if (Option.isSome(runningTimer)) {
              return yield* new TimerAlreadyRunningError({
                workspaceMemberId: workspaceActor.workspaceMemberId,
                timerId: runningTimer.value.id,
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

            return yield* timeEntryRepository.insertTimer(timer);
          }, transaction.run)
        ),
        stopTimer: makeCommandOperation(
          StopTimerCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.stopTimer")(function* ({
            input: { id: timeEntryId, stoppedAt },
          }) {
            const timer = yield* getTimer(timeEntryId);

            const completedTimeEntry = yield* stopTimer(timer, stoppedAt);

            return yield* timeEntryRepository.updateCompletedTimeEntry(
              completedTimeEntry
            );
          }, transaction.run)
        ),
        createCompletedTimeEntry: makeCommandOperation(
          CreateCompletedTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.createCompletedTimeEntry")(
            function* ({ input }) {
              return yield* makeCheckAndInsertCompletedTimeEntry({
                ...input,
                workspaceMemberId: workspaceActor.workspaceMemberId,
              });
            },
            transaction.run
          )
        ),
        createCompletedTimeEntryForMember: makeCommandOperation(
          CreateCompletedTimeEntryForMemberCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.createCompletedTimeEntryForMember")(
            function* ({ input }) {
              return yield* makeCheckAndInsertCompletedTimeEntry(input);
            },
            transaction.run
          )
        ),
        updateCompletedTimeEntry: makeCommandOperation(
          UpdateCompletedTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.updateCompletedTimeEntry")(
            function* ({ input: { id: timeEntryId, patch } }) {
              const completedTimeEntry =
                yield* getCompletedTimeEntry(timeEntryId);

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

              return yield* timeEntryRepository.updateCompletedTimeEntry(
                updated
              );
            },
            transaction.run
          )
        ),
        deleteTimeEntry: makeCommandOperation(
          DeleteTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.deleteTimeEntry")(function* ({
            input: { id: timeEntryId },
          }) {
            const timeEntry = yield* getManagedTimeEntry(timeEntryId);

            return yield* timeEntryRepository.delete(timeEntry);
          }, transaction.run)
        ),
      });
    })
  );
}
