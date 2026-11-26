import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityRepository } from "./activity-repository.ts";
import { Activity, archiveActivity, unarchiveActivity } from "./activity.ts";
import * as syncCommands from "./sync-commands.ts";

export class ActivityOperations extends Context.Service<
  ActivityOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/activity/ActivityOperations") {
  static readonly layer = Layer.effect(
    ActivityOperations,
    Effect.gen(function* () {
      const activityRepository = yield* ActivityRepository;
      const workspaceActor = yield* WorkspaceActor;

      return ActivityOperations.of({
        "activity/CreateActivity": makeWorkspaceSyncOperation(
          syncCommands.CreateActivityCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ activityId, ...fields }) {
            return yield* activityRepository.insert(
              Activity.make({ ...fields, id: activityId })
            );
          })
        ),
        "activity/UpdateActivity": makeWorkspaceSyncOperation(
          syncCommands.UpdateActivityCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ activityId, patch }) {
            const activity = yield* activityRepository.getById(activityId);

            const updated = Activity.make({ ...activity, ...patch });

            return yield* activityRepository.update(updated);
          })
        ),
        "activity/ArchiveActivity": makeWorkspaceSyncOperation(
          syncCommands.ArchiveActivityCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ activityId, archivedAt }) {
            const activity = yield* activityRepository.getById(activityId);

            const archived = archiveActivity(activity, archivedAt);

            return yield* activityRepository.update(archived);
          })
        ),
        "activity/UnarchiveActivity": makeWorkspaceSyncOperation(
          syncCommands.UnarchiveActivityCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            const unarchived = unarchiveActivity(activity);

            return yield* activityRepository.update(unarchived);
          })
        ),
        "activity/DeleteActivity": makeWorkspaceSyncOperation(
          syncCommands.DeleteActivityCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            return yield* activityRepository.delete(activity);
          })
        ),
      });
    })
  );
}
