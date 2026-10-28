import { Transaction } from "@recount/kernel";
import type { ActivityId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import type { DateTime } from "effect";

import type {
  ActivityInUseError,
  ActivityNotFoundError,
} from "./activity-errors.ts";
import { ActivityLookupRepository } from "./activity-lookup-repository.ts";
import { ActivityRepository } from "./activity-repository.ts";
import { Activity, archiveActivity, unarchiveActivity } from "./activity.ts";
import type { ActivityPatch } from "./activity.ts";

interface ActivityOperationsShape {
  readonly create: (activity: Activity) => Effect.Effect<Activity>;
  readonly update: (
    activityId: ActivityId,
    patch: ActivityPatch
  ) => Effect.Effect<Activity, ActivityNotFoundError>;
  readonly archive: (
    activityId: ActivityId,
    archivedAt: DateTime.Utc
  ) => Effect.Effect<Activity, ActivityNotFoundError>;
  readonly unarchive: (
    activityId: ActivityId
  ) => Effect.Effect<Activity, ActivityNotFoundError>;
  readonly delete: (
    activityId: ActivityId
  ) => Effect.Effect<void, ActivityInUseError | ActivityNotFoundError>;
}

export class ActivityOperations extends Context.Service<
  ActivityOperations,
  ActivityOperationsShape
>()("@recount/activity/ActivityOperations") {
  static readonly layer = Layer.effect(
    ActivityOperations,
    Effect.gen(function* () {
      const activityRepository = yield* ActivityRepository;
      const activityLookup = yield* ActivityLookupRepository;
      const transaction = yield* Transaction;

      return ActivityOperations.of({
        create: Effect.fn("ActivityOperations.create")(function* (activity) {
          return yield* transaction.run(activityRepository.insert(activity));
        }),
        update: Effect.fn("ActivityOperations.update")(
          function* (activityId, patch) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* activityLookup.getById(activityId);

                const updated = Activity.make({ ...activity, ...patch });

                return yield* activityRepository.update(updated);
              })
            );
          }
        ),
        archive: Effect.fn("ActivityOperations.archive")(
          function* (activityId, archivedAt) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* activityLookup.getById(activityId);

                const archived = archiveActivity(activity, archivedAt);

                return yield* activityRepository.update(archived);
              })
            );
          }
        ),
        unarchive: Effect.fn("ActivityOperations.unarchive")(
          function* (activityId) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* activityLookup.getById(activityId);

                const unarchived = unarchiveActivity(activity);

                return yield* activityRepository.update(unarchived);
              })
            );
          }
        ),
        delete: Effect.fn("ActivityOperations.delete")(function* (activityId) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const activity = yield* activityLookup.getById(activityId);

              yield* activityRepository.delete(activity);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
