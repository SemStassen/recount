import { Database, activitiesTable, isConstraintError } from "@recount/db";
import {
  ActivityInUseError,
  ActivityNotFoundError,
} from "@recount/domain/activity";
import {
  ActivityRepository,
  ActivityRow,
} from "@recount/domain/activity/ports";
import { ActivityId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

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
          .for("no key update")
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
          .onConflictDoNothing({ target: activitiesTable.id })
          .returning()
          .execute(),
    });

    const updateActivity = SqlSchema.findOne({
      Request: Schema.Struct({
        activityId: ActivityRow.fields.id,
        values: Schema.Struct({
          name: ActivityRow.fields.name,
          archivedAt: ActivityRow.fields.archivedAt,
        }),
      }),
      Result: ActivityRow,
      execute: ({ activityId, values }) =>
        database.drizzle
          .update(activitiesTable)
          .set(values)
          .where(
            and(
              eq(activitiesTable.id, activityId),
              eq(activitiesTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    const deleteActivity = SqlSchema.void({
      Request: ActivityRow.fields.id,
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
            Effect.fromOption(() =>
              ActivityNotFoundError.make({ activityId: id })
            )
          )
        );
      }),
      insert: Effect.fn("ActivityRepository.insert")(function* (activity) {
        return yield* insertActivity(activity).pipe(Effect.orDie);
      }),
      update: Effect.fn("ActivityRepository.update")(function* (activity) {
        return yield* updateActivity({
          activityId: activity.id,
          values: activity,
        }).pipe(Effect.orDie);
      }),
      delete: Effect.fn("ActivityRepository.delete")(function* (activity) {
        return yield* deleteActivity(activity.id).pipe(
          Effect.catchIf(
            isConstraintError,
            () =>
              Effect.fail(ActivityInUseError.make({ activityId: activity.id })),
            Effect.die
          )
        );
      }),
    });
  })
);
