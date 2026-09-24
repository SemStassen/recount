import { Database, activitiesTable } from "@recount/db";
import { RepositoryError, WorkspaceActor } from "@recount/kernel";
import { ActivityNotFoundError } from "@recount/modules/activity";
import {
  ActivityRepository,
  ActivityRow,
} from "@recount/modules/activity/composition";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

export const ActivityRepositoryLayer = Layer.effect(
  ActivityRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const findActivityById = SqlSchema.findOneOption({
      Request: ActivityRow.fields.id,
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
          .for("update")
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
          .returning()
          .execute(),
    });

    return ActivityRepository.of({
      findById: Effect.fn("ActivityRepository.findById")(
        function* (activityId) {
          return yield* findActivityById(activityId).pipe(mapSqlSchemaErrors);
        }
      ),
      insert: Effect.fn("ActivityRepository.insert")(function* (activity) {
        return yield* insertActivity(activity).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) =>
              new RepositoryError.Unexpected({
                cause: e,
              }),
          })
        );
      }),
      update: Effect.fn("ActivityRepository.update")(function* (activity) {
        return yield* updateActivity({
          activityId: activity.id,
          values: {
            name: activity.name,
            archivedAt: activity.archivedAt,
          },
        }).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new ActivityNotFoundError({ activityId: activity.id }),
          })
        );
      }),
      delete: Effect.fn("ActivityRepository.delete")(function* (activity) {
        yield* deleteActivity(activity.id).pipe(mapSqlSchemaErrors);
      }),
    });
  })
);
