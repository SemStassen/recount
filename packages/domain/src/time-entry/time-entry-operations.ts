import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type {
  ActivityId,
  WorkspaceSyncOperations,
  ProjectId,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityLookupRepository } from "#activity/operations";
import { ProjectLookupRepository } from "#project/operations";
import { WorkspaceMemberLookupRepository } from "#workspace-member/operations";

import * as syncCommands from "./sync-commands.ts";
import {
  ActivityNotAssignableError,
  ProjectNotAssignableError,
} from "./time-entry-errors.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import {
  canAssignActivity,
  canAssignProject,
  TimeEntry,
} from "./time-entry.ts";

export class TimeEntryOperations extends Context.Service<
  TimeEntryOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/time-entry/TimeEntryOperations") {
  static readonly layer = Layer.effect(
    TimeEntryOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const timeEntryRepository = yield* TimeEntryRepository;
      const activityLookupRepository = yield* ActivityLookupRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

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

      return TimeEntryOperations.of({
        "time-entry/CreateTimeEntry": makeWorkspaceSyncOperation(
          syncCommands.CreateTimeEntryCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ timeEntryId, ...fields }) {
            const timeEntry = TimeEntry.make({ ...fields, id: timeEntryId });

            yield* workspaceMemberLookupRepository.getById(
              timeEntry.workspaceMemberId
            );

            if (timeEntry.projectId !== null) {
              yield* checkProjectAssignment(timeEntry.projectId);
            }

            if (timeEntry.activityId !== null) {
              yield* checkActivityAssignment(timeEntry.activityId);
            }

            return yield* timeEntryRepository.insert(timeEntry);
          })
        ),
        "time-entry/UpdateTimeEntry": makeWorkspaceSyncOperation(
          syncCommands.UpdateTimeEntryCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ timeEntryId, patch }) {
            const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

            const updated = TimeEntry.make({ ...timeEntry, ...patch });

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
          })
        ),
        "time-entry/DeleteTimeEntry": makeWorkspaceSyncOperation(
          syncCommands.DeleteTimeEntryCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ timeEntryId }) {
            const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

            return yield* timeEntryRepository.delete(timeEntry);
          })
        ),
      });
    })
  );
}
