import type { CommandRejection } from "@recount/kernel";
import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityRepository } from "./activity-repository.ts";
import { Activity, archiveActivity, unarchiveActivity } from "./activity.ts";
import type {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "./commands.ts";

interface ActivityOperationsShape {
  readonly create: (command: CreateActivityCommand) => Effect.Effect<Activity>;
  readonly update: (
    command: UpdateActivityCommand
  ) => Effect.Effect<Activity, CommandRejection<typeof UpdateActivityCommand>>;
  readonly archive: (
    command: ArchiveActivityCommand
  ) => Effect.Effect<Activity, CommandRejection<typeof ArchiveActivityCommand>>;
  readonly unarchive: (
    command: UnarchiveActivityCommand
  ) => Effect.Effect<
    Activity,
    CommandRejection<typeof UnarchiveActivityCommand>
  >;
  readonly delete: (
    command: DeleteActivityCommand
  ) => Effect.Effect<void, CommandRejection<typeof DeleteActivityCommand>>;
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

      return ActivityOperations.of({
        create: Effect.fn("ActivityOperations.create")(function* ({ input }) {
          return yield* transaction.run(
            activityRepository.insert(Activity.make(input))
          );
        }),
        update: Effect.fn("ActivityOperations.update")(function* ({
          input: { id: activityId, patch },
        }) {
          const activity = yield* activityRepository.getById(activityId);

          const updated = Activity.make({ ...activity, ...patch });

          return yield* activityRepository.update(updated);
        }, transaction.run),
        archive: Effect.fn("ActivityOperations.archive")(function* ({
          input: { id: activityId, archivedAt },
        }) {
          const activity = yield* activityRepository.getById(activityId);

          const archived = archiveActivity(activity, archivedAt);

          return yield* activityRepository.update(archived);
        }, transaction.run),
        unarchive: Effect.fn("ActivityOperations.unarchive")(function* ({
          input: { id: activityId },
        }) {
          const activity = yield* activityRepository.getById(activityId);

          const unarchived = unarchiveActivity(activity);

          return yield* activityRepository.update(unarchived);
        }, transaction.run),
        delete: Effect.fn("ActivityOperations.delete")(function* ({
          input: { id: activityId },
        }) {
          const activity = yield* activityRepository.getById(activityId);

          yield* activityRepository.delete(activity);

          return yield* Effect.void;
        }, transaction.run),
      });
    })
  );
}
