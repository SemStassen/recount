import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { ActivityId, CommandOperation, ProjectId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityLookupRepository } from "#activity";
import { ProjectLookupRepository } from "#project";

import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "./commands.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import {
  canAssignActivity,
  canAssignProject,
  makeTimeEntry,
  updateTimeEntry,
} from "./time-entry/time-entry.ts";
import {
  ActivityNotAssignableError,
  ProjectNotAssignableError,
} from "./time-tracking-errors.ts";

interface TimeTrackingOperationsShape {
  readonly createTimeEntry: CommandOperation<
    typeof CreateTimeEntryCommand,
    TimeEntry
  >;
  readonly updateTimeEntry: CommandOperation<
    typeof UpdateTimeEntryCommand,
    TimeEntry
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

      return TimeTrackingOperations.of({
        createTimeEntry: makeCommandOperation(
          CreateTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.createTimeEntry")(function* ({
            input,
          }) {
            const timeEntry = yield* makeTimeEntry(input);

            if (timeEntry.projectId !== null) {
              yield* checkProjectAssignment(timeEntry.projectId);
            }

            if (timeEntry.activityId !== null) {
              yield* checkActivityAssignment(timeEntry.activityId);
            }

            return yield* timeEntryRepository.insert(timeEntry);
          }, transaction.run)
        ),
        updateTimeEntry: makeCommandOperation(
          UpdateTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.updateTimeEntry")(function* ({
            input: { id: timeEntryId, patch },
          }) {
            const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

            const updated = yield* updateTimeEntry(timeEntry, patch);

            // Existing links stay valid after a Project or Activity is archived.
            if (
              updated.projectId !== null &&
              updated.projectId !== timeEntry.projectId
            ) {
              yield* checkProjectAssignment(updated.projectId);
            }

            if (
              updated.activityId !== null &&
              updated.activityId !== timeEntry.activityId
            ) {
              yield* checkActivityAssignment(updated.activityId);
            }

            return yield* timeEntryRepository.update(updated);
          }, transaction.run)
        ),
        deleteTimeEntry: makeCommandOperation(
          DeleteTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeTrackingOperations.deleteTimeEntry")(function* ({
            input: { id: timeEntryId },
          }) {
            const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

            return yield* timeEntryRepository.delete(timeEntry);
          }, transaction.run)
        ),
      });
    })
  );
}
