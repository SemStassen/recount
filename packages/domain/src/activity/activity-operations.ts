import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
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
} from "./commands.ts";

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
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      return ActivityOperations.of({
        create: makeCommandOperation(
          CreateActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.create")(function* ({ input }) {
            return yield* activityRepository.insert(Activity.make(input));
          }, transaction.run)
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
          }, transaction.run)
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
          }, transaction.run)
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
          }, transaction.run)
        ),
        delete: makeCommandOperation(
          DeleteActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.delete")(function* ({
            input: { id: activityId },
          }) {
            const activity = yield* activityRepository.getById(activityId);

            return yield* activityRepository.delete(activity);
          }, transaction.run)
        ),
      });
    })
  );
}
