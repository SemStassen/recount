import { Database, activitiesTable, timeEntriesTable } from "@recount/db";
import {
  ActivityInUseError,
  ActivityNotFoundError,
} from "@recount/domain/activity";
import {
  ActivityRepository,
  ActivityRow,
} from "@recount/domain/activity/ports";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq, notExists } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const ActivityRepositoryPgLayer = Layer.effect(
  ActivityRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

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

    const updateActivity = SqlSchema.findOneOption({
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

    const deleteUnusedActivity = SqlSchema.findOneOption({
      Request: ActivityRow.fields.id,
      Result: ActivityRow,
      execute: (activityId) =>
        database.drizzle
          .delete(activitiesTable)
          .where(
            and(
              eq(activitiesTable.id, activityId),
              eq(activitiesTable.workspaceId, workspaceActor.workspaceId),
              notExists(
                database.drizzle
                  .select({ id: timeEntriesTable.id })
                  .from(timeEntriesTable)
                  .where(
                    and(
                      eq(timeEntriesTable.activityId, activitiesTable.id),
                      eq(
                        timeEntriesTable.workspaceId,
                        activitiesTable.workspaceId
                      )
                    )
                  )
              )
            )
          )
          .returning()
          .execute(),
    });

    return ActivityRepository.of({
      insert: Effect.fn("ActivityRepository.insert")(function* (activity) {
        return yield* insertActivity(activity).pipe(Effect.orDie);
      }),
      update: Effect.fn("ActivityRepository.update")(function* (activity) {
        return yield* updateActivity({
          activityId: activity.id,
          values: activity,
        }).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new ActivityNotFoundError({ activityId: activity.id })
            )
          )
        );
      }),
      delete: Effect.fn("ActivityRepository.delete")(function* (activity) {
        // The caller holds the row, so no deleted row means a Time Entry still uses it.
        yield* deleteUnusedActivity(activity.id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new ActivityInUseError({ activityId: activity.id })
            )
          )
        );
      }),
    });
  })
);
