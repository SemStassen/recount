import type { WorkspaceWriteOrder, CommandOperation } from "@recount/kernel";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityRepository } from "./activity-repository.ts";
import { Activity, archiveActivity, unarchiveActivity } from "./activity.ts";
import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "./commands.ts";

interface ActivityOperationsShape {
  readonly create: CommandOperation<
    typeof CreateActivityCommand,
    Activity,
    WorkspaceWriteOrder
  >;
  readonly update: CommandOperation<
    typeof UpdateActivityCommand,
    Activity,
    WorkspaceWriteOrder
  >;
  readonly archive: CommandOperation<
    typeof ArchiveActivityCommand,
    Activity,
    WorkspaceWriteOrder
  >;
  readonly unarchive: CommandOperation<
    typeof UnarchiveActivityCommand,
    Activity,
    WorkspaceWriteOrder
  >;
  readonly delete: CommandOperation<
    typeof DeleteActivityCommand,
    void,
    WorkspaceWriteOrder
  >;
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
          Effect.fn("ActivityOperations.create")(function* ({ input }) {
            return yield* activityRepository.insert(Activity.make(input));
          })
        ),
        update: makeCommandOperation(
          UpdateActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.update")(function* ({
            input: { id: activityId, patch },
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
            input: { id: activityId, archivedAt },
          }) {
            const activity = yield* activityRepository.getById(activityId);

            const archived = archiveActivity(activity, archivedAt);

            return yield* activityRepository.update(archived);
          })
        ),
        unarchive: makeCommandOperation(
          UnarchiveActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.unarchive")(function* ({
            input: { id: activityId },
          }) {
            const activity = yield* activityRepository.getById(activityId);

            const unarchived = unarchiveActivity(activity);

            return yield* activityRepository.update(unarchived);
          })
        ),
        delete: makeCommandOperation(
          DeleteActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.delete")(function* ({
            input: { id: activityId },
          }) {
            const activity = yield* activityRepository.getById(activityId);

            return yield* activityRepository.delete(activity);
          })
        ),
      });
    })
  );
}
