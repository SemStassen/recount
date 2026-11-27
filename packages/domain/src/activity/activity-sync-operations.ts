import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityRepository } from "./activity-repository.ts";
import { Activity, archiveActivity, unarchiveActivity } from "./activity.ts";
import * as syncCommands from "./sync-commands.ts";

export class ActivitySyncOperations extends Context.Service<
  ActivitySyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/activity/ActivitySyncOperations") {
  static readonly layer = Layer.effect(
    ActivitySyncOperations,
    Effect.gen(function* () {
      const activityRepository = yield* ActivityRepository;

      return ActivitySyncOperations.of({
        "activity/CreateActivity": yield* makeWorkspaceSyncOperation(
          syncCommands.CreateActivityCommand,
          function* ({ activityId, ...fields }) {
            return yield* activityRepository.insert(
              Activity.make({ ...fields, id: activityId })
            );
          }
        ),
        "activity/UpdateActivity": yield* makeWorkspaceSyncOperation(
          syncCommands.UpdateActivityCommand,
          function* ({ activityId, patch }) {
            const activity = yield* activityRepository.getById(activityId);

            const updated = Activity.make({ ...activity, ...patch });

            return yield* activityRepository.update(updated);
          }
        ),
        "activity/ArchiveActivity": yield* makeWorkspaceSyncOperation(
          syncCommands.ArchiveActivityCommand,
          function* ({ activityId, archivedAt }) {
            const activity = yield* activityRepository.getById(activityId);

            const archived = archiveActivity(activity, archivedAt);

            return yield* activityRepository.update(archived);
          }
        ),
        "activity/UnarchiveActivity": yield* makeWorkspaceSyncOperation(
          syncCommands.UnarchiveActivityCommand,
          function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            const unarchived = unarchiveActivity(activity);

            return yield* activityRepository.update(unarchived);
          }
        ),
        "activity/DeleteActivity": yield* makeWorkspaceSyncOperation(
          syncCommands.DeleteActivityCommand,
          function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            return yield* activityRepository.delete(activity);
          }
        ),
      });
    })
  );
}
