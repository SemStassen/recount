import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { ActivityId, CommandOperation, ProjectId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityLookupRepository } from "#activity";
import { ProjectLookupRepository } from "#project";
import { WorkspaceMemberLookupRepository } from "#workspace-member";

import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "./commands.ts";
import {
  ActivityNotAssignableError,
  ProjectNotAssignableError,
} from "./time-entry-errors.ts";
import { TimeEntryRepository } from "./time-entry-repository.ts";
import type { TimeEntry } from "./time-entry.ts";
import {
  canAssignActivity,
  canAssignProject,
  makeTimeEntry,
} from "./time-entry.ts";

interface TimeEntryOperationsShape {
  readonly create: CommandOperation<typeof CreateTimeEntryCommand, TimeEntry>;
  readonly update: CommandOperation<typeof UpdateTimeEntryCommand, TimeEntry>;
  readonly delete: CommandOperation<typeof DeleteTimeEntryCommand, void>;
}

export class TimeEntryOperations extends Context.Service<
  TimeEntryOperations,
  TimeEntryOperationsShape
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
        create: makeCommandOperation(
          CreateTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeEntryOperations.create")(function* ({ input }) {
            const timeEntry = yield* makeTimeEntry(input);

            yield* workspaceMemberLookupRepository.getById({
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: timeEntry.workspaceMemberId,
            });

            if (timeEntry.projectId !== null) {
              yield* checkProjectAssignment(timeEntry.projectId);
            }

            if (timeEntry.activityId !== null) {
              yield* checkActivityAssignment(timeEntry.activityId);
            }

            return yield* timeEntryRepository.insert(timeEntry);
          })
        ),
        update: makeCommandOperation(
          UpdateTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeEntryOperations.update")(function* ({
            input: { id: timeEntryId, patch },
          }) {
            const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

            const updated = yield* makeTimeEntry({ ...timeEntry, ...patch });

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
        delete: makeCommandOperation(
          DeleteTimeEntryCommand,
          workspaceActor,
          Effect.fn("TimeEntryOperations.delete")(function* ({
            input: { id: timeEntryId },
          }) {
            const timeEntry = yield* timeEntryRepository.getById(timeEntryId);

            return yield* timeEntryRepository.delete(timeEntry);
          })
        ),
      });
    })
  );
}
