import { Database, activitiesTable } from "@recount/db";
import { ActivityId, WorkspaceActor } from "@recount/kernel";
import {
  ActivityLookupRepository,
  ActivityNotFoundError,
} from "@recount/modules/activity";
import { ActivityRow } from "@recount/modules/activity/composition";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

export const ActivityLookupRepositoryLayer = Layer.effect(
  ActivityLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getActivityById = SqlSchema.findOne({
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
          .for("update")
          .execute(),
    });

    return ActivityLookupRepository.of({
      getById: Effect.fn("ActivityLookupRepository.getById")(function* (id) {
        return yield* getActivityById(id).pipe(
          mapFindOneErrors({
            onEmptyResult: () => new ActivityNotFoundError({ activityId: id }),
          })
        );
      }),
    });
  })
);
