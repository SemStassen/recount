import { Database, activitiesTable } from "@recount/db";
import { ActivityNotFoundError } from "@recount/domain/activity";
import { ActivityLookupRepository } from "@recount/domain/activity/operations";
import { ActivityId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { ActivityRow } from "./activity-row.ts";

export const activityLookupRepositoryPgLayer = Layer.effect(
  ActivityLookupRepository,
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

    return ActivityLookupRepository.of({
      getById: Effect.fn("ActivityLookupRepository.getById")(function* (id) {
        return yield* getActivityById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new ActivityNotFoundError({ activityId: id })
            )
          )
        );
      }),
    });
  })
);
