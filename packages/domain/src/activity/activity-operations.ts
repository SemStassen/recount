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
} from "./commands.ts";

interface ActivityOperationsShape {
  readonly create: CommandOperation<typeof CreateActivityCommand>;
  readonly update: CommandOperation<typeof UpdateActivityCommand>;
  readonly archive: CommandOperation<typeof ArchiveActivityCommand>;
  readonly unarchive: CommandOperation<typeof UnarchiveActivityCommand>;
  readonly delete: CommandOperation<typeof DeleteActivityCommand>;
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
            yield* activityRepository.insert(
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

            yield* activityRepository.update(updated);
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

            yield* activityRepository.update(archived);
          })
        ),
        unarchive: makeCommandOperation(
          UnarchiveActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.unarchive")(function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            const unarchived = unarchiveActivity(activity);

            yield* activityRepository.update(unarchived);
          })
        ),
        delete: makeCommandOperation(
          DeleteActivityCommand,
          workspaceActor,
          Effect.fn("ActivityOperations.delete")(function* ({ activityId }) {
            const activity = yield* activityRepository.getById(activityId);

            yield* activityRepository.delete(activity);
          })
        ),
      });
    })
  );
}
