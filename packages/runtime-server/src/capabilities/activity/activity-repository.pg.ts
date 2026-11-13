import { Database, activitiesTable, isConstraintError } from "@recount/db";
import {
  ActivityInUseError,
  ActivityNotFoundError,
} from "@recount/domain/activity";
import { ActivityRepository } from "@recount/domain/activity/ports";
import { ActivityId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { ActivityRow } from "./activity-row.ts";

export const activityRepositoryPgLayer = Layer.effect(
  ActivityRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getActivityById = SqlSchema.findOneOption({
      Request: ActivityId,
      Result: ActivityRow,
      execute: (activityId) =>
        database.drizzle
          .select()
          .from(activitiesTable)
          .where(
            and(
              eq(activitiesTable.id, activityId),
              eq(activitiesTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .limit(1)
          .execute(),
    });

    const insertActivity = SqlSchema.findOne({
      Request: ActivityRow,
      Result: ActivityRow,
      execute: (activity) =>
        database.drizzle
          .insert(activitiesTable)
          .values({
            ...activity,
            workspaceId: workspaceActor.workspaceId,
          })
          .returning()
          .execute(),
    });

    const updateActivity = SqlSchema.findOne({
      Request: ActivityRow,
      Result: ActivityRow,
      execute: (activity) =>
        database.drizzle
          .update(activitiesTable)
          .set(activity)
          .where(
            and(
              eq(activitiesTable.id, activity.id),
              eq(activitiesTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    const deleteActivity = SqlSchema.void({
      Request: ActivityId,
      execute: (activityId) =>
        database.drizzle
          .delete(activitiesTable)
          .where(
            and(
              eq(activitiesTable.id, activityId),
              eq(activitiesTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .execute(),
    });

    return ActivityRepository.of({
      getById: Effect.fn("ActivityRepository.getById")(function* (id) {
        return yield* getActivityById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new ActivityNotFoundError({ activityId: id })
            )
          )
        );
      }),
      insert: Effect.fn("ActivityRepository.insert")(function* (activity) {
        return yield* insertActivity(activity).pipe(Effect.orDie);
      }),
      update: Effect.fn("ActivityRepository.update")(function* (activity) {
        return yield* updateActivity(activity).pipe(Effect.orDie);
      }),
      delete: Effect.fn("ActivityRepository.delete")(function* (activity) {
        return yield* deleteActivity(activity.id).pipe(
          Effect.catchIf(
            isConstraintError,
            () =>
              Effect.fail(new ActivityInUseError({ activityId: activity.id })),
            Effect.die
          )
        );
      }),
    });
  })
);
