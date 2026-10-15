import { Database, activitiesTable } from "@recount/db";
import {
  ActivityLookupRepository,
  ActivityNotFoundError,
} from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import { ActivityId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

export const ActivityLookupRepositoryPgLayer = Layer.effect(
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
