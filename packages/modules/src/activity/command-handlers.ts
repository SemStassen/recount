import { Transaction } from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { ActivityNotFoundError } from "./activity-errors.ts";
import { ActivityRepository } from "./activity-repository.ts";
import {
  Activity,
  archiveActivity,
  unarchiveActivity,
  updateActivity,
} from "./activity.ts";
import type {
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UpdateActivityCommand,
} from "./commands.ts";

interface ActivityCommandHandlersShape {
  readonly create: (
    command: CreateActivityCommand
  ) => Effect.Effect<Activity, RepositoryError.Unexpected | TransactionError>;
  readonly update: (
    command: UpdateActivityCommand
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly archive: (
    command: ArchiveActivityCommand
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly unarchive: (
    command: UnarchiveActivityCommand
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly delete: (
    command: DeleteActivityCommand
  ) => Effect.Effect<
    void,
    ActivityNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

export class ActivityCommandHandlers extends Context.Service<
  ActivityCommandHandlers,
  ActivityCommandHandlersShape
>()("@recount/activity/ActivityCommandHandlers") {
  static readonly layer = Layer.effect(
    ActivityCommandHandlers,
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

      return ActivityCommandHandlers.of({
        create: Effect.fn("ActivityCommandHandlers.create")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                return yield* activityRepo.insert(
                  Activity.make({ ...command, archivedAt: null })
                );
              })
            );
          }
        ),
        update: Effect.fn("ActivityCommandHandlers.update")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(command.id);

                const updated = updateActivity(activity, command.patch);

                return yield* activityRepo.update(updated);
              })
            );
          }
        ),
        archive: Effect.fn("ActivityCommandHandlers.archive")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(command.id);

                const archived = archiveActivity(activity, yield* DateTime.now);

                return yield* activityRepo.update(archived);
              })
            );
          }
        ),
        unarchive: Effect.fn("ActivityCommandHandlers.unarchive")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(command.id);

                const unarchived = unarchiveActivity(activity);

                return yield* activityRepo.update(unarchived);
              })
            );
          }
        ),
        delete: Effect.fn("ActivityCommandHandlers.delete")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const activity = yield* requireActivity(command.id);

                yield* activityRepo.delete(activity);

                return yield* Effect.void;
              })
            );
          }
        ),
      });
    })
  );
}
