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
>()("@recount/activity/ActivityOperations") {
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
          return yield* transaction.run(
            Effect.gen(function* () {
              const activity = yield* activityRepository.getById(activityId);

              const updated = Activity.make({ ...activity, ...patch });

              return yield* activityRepository.update(updated);
            })
          );
        }),
        archive: Effect.fn("ActivityOperations.archive")(function* ({
          input: { id: activityId, archivedAt },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const activity = yield* activityRepository.getById(activityId);

              const archived = archiveActivity(activity, archivedAt);

              return yield* activityRepository.update(archived);
            })
          );
        }),
        unarchive: Effect.fn("ActivityOperations.unarchive")(function* ({
          input: { id: activityId },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const activity = yield* activityRepository.getById(activityId);

              const unarchived = unarchiveActivity(activity);

              return yield* activityRepository.update(unarchived);
            })
          );
        }),
        delete: Effect.fn("ActivityOperations.delete")(function* ({
          input: { id: activityId },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const activity = yield* activityRepository.getById(activityId);

              yield* activityRepository.delete(activity);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
