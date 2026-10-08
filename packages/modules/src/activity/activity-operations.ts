import { Transaction } from "@recount/kernel";
import type {
  ActivityId,
  RepositoryError,
  TransactionError,
} from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { ActivityNotFoundError } from "./activity-errors.ts";
import { ActivityRepository } from "./activity-repository.ts";
import {
  archiveActivity,
  unarchiveActivity,
  updateActivity,
} from "./activity.ts";
import type { Activity, ActivityPatch } from "./activity.ts";

interface ActivityOperationsShape {
  readonly create: (
    activity: Activity
  ) => Effect.Effect<Activity, RepositoryError.Unexpected | TransactionError>;
  readonly update: (
    activityId: ActivityId,
    patch: ActivityPatch
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly archive: (
    activityId: ActivityId
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly unarchive: (
    activityId: ActivityId
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly delete: (
    activityId: ActivityId
  ) => Effect.Effect<
    void,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

export class ActivityOperations extends Context.Service<
  ActivityOperations,
  ActivityOperationsShape
>()("@recount/activity/ActivityOperations") {
  static readonly layer = Layer.effect(
    ActivityOperations,
    Effect.gen(function* () {
      const activityRepo = yield* ActivityRepository;
      const transaction = yield* Transaction;

      const requireActivity = (id: Activity["id"]) =>
        activityRepo.findById(id).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () =>
                Effect.fail(new ActivityNotFoundError({ activityId: id })),
              onSome: Effect.succeed,
            })
          )
        );

      return ActivityOperations.of({
        create: Effect.fn("ActivityOperations.create")(function* (activity) {
          return yield* transaction.run(activityRepo.insert(activity));
        }),
        update: Effect.fn("ActivityOperations.update")(
          function* (activityId, patch) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(activityId);

                const updated = updateActivity(activity, patch);

                return yield* activityRepo.update(updated);
              })
            );
          }
        ),
        archive: Effect.fn("ActivityOperations.archive")(
          function* (activityId) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(activityId);

                const archived = archiveActivity(activity, yield* DateTime.now);

                return yield* activityRepo.update(archived);
              })
            );
          }
        ),
        unarchive: Effect.fn("ActivityOperations.unarchive")(
          function* (activityId) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(activityId);

                const unarchived = unarchiveActivity(activity);

                return yield* activityRepo.update(unarchived);
              })
            );
          }
        ),
        delete: Effect.fn("ActivityOperations.delete")(function* (activityId) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const activity = yield* requireActivity(activityId);

              yield* activityRepo.delete(activity);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
