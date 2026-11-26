import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityRepository } from "./activity-repository.ts";
import { Activity, archiveActivity, unarchiveActivity } from "./activity.ts";
import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "./sync-commands.ts";

interface ActivityOperationsShape {
  readonly create: CommandOperation<typeof CreateActivityCommand, Activity>;
  readonly update: CommandOperation<typeof UpdateActivityCommand, Activity>;
  readonly archive: CommandOperation<typeof ArchiveActivityCommand, Activity>;
  readonly unarchive: CommandOperation<
    typeof UnarchiveActivityCommand,
    Activity
  >;
  readonly delete: CommandOperation<typeof DeleteActivityCommand, void>;
}

export class ActivityOperations extends Context.Service<
  ActivityOperations,
  ActivityOperationsShape
>()("@recount/domain/activity/ActivityOperations") {
  static readonly layer = Layer.effect(
    ActivityOperations,
    Effect.gen(function* () {
      const activityRepository = yield* ActivityRepository;
      const workspaceActor = yield* WorkspaceActor;

      return ActivityOperations.of({
        create: makeCommandOperation(
          CreateActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.create")(function* ({
            activityId,
            ...fields
          }) {
            return yield* activityRepository.insert(
              Activity.make({ ...fields, id: activityId })
            );
          })
        ),
        update: makeCommandOperation(
          UpdateActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.update")(function* ({
            activityId,
            patch,
          }) {
            const activity = yield* activityRepository.getById(activityId);

            const updated = Activity.make({ ...activity, ...patch });

            return yield* activityRepository.update(updated);
          })
        ),
        archive: makeCommandOperation(
          ArchiveActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.archive")(function* ({
            activityId,
            archivedAt,
          }) {
            const activity = yield* activityRepository.getById(activityId);

            const archived = archiveActivity(activity, archivedAt);

            return yield* activityRepository.update(archived);
          })
        ),
        unarchive: makeCommandOperation(
          UnarchiveActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.unarchive")(function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            const unarchived = unarchiveActivity(activity);

            return yield* activityRepository.update(unarchived);
          })
        ),
        delete: makeCommandOperation(
          DeleteActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.delete")(function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            return yield* activityRepository.delete(activity);
          })
        ),
      });
    })
  );
}

export const activitySyncCommandHandlers = (
  activityOperations: ActivityOperations["Service"]
) => ({
  "activity/CreateActivity": activityOperations.create,
  "activity/UpdateActivity": activityOperations.update,
  "activity/ArchiveActivity": activityOperations.archive,
  "activity/UnarchiveActivity": activityOperations.unarchive,
  "activity/DeleteActivity": activityOperations.delete,
});
