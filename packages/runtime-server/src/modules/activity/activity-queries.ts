import { Database, activitiesTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type { ActivityId } from "@recount/kernel";
import type { Activity } from "@recount/modules/activity";
import { ActivityNotFoundError } from "@recount/modules/activity";
import { ActivityRow } from "@recount/modules/activity/composition";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

interface ActivityQueriesShape {
  readonly getById: (
    id: ActivityId
  ) => Effect.Effect<Activity, ActivityNotFoundError>;
  readonly list: Effect.Effect<ReadonlyArray<Activity>>;
}

export class ActivityQueries extends Context.Service<
  ActivityQueries,
  ActivityQueriesShape
>()("@recount/runtime-server/ActivityQueries") {
  static readonly layer = Layer.effect(
    ActivityQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const getActivity = SqlSchema.findOne({
        Request: ActivityRow.fields.id,
        Result: ActivityRow,
        execute: (id) =>
          database.drizzle
            .select()
            .from(activitiesTable)
            .where(
              and(
                eq(activitiesTable.id, id),
                eq(activitiesTable.workspaceId, workspaceActor.workspaceId)
              )
            )
            .limit(1)
            .execute(),
      });

      const listActivities = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ActivityRow,
        execute: () =>
          database.drizzle
            .select()
            .from(activitiesTable)
            .where(eq(activitiesTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      return ActivityQueries.of({
        getById: Effect.fn("ActivityQueries.getById")(function* (id) {
          return yield* getActivity(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () =>
                new ActivityNotFoundError({ activityId: id }),
            })
          );
        }),
        list: listActivities().pipe(
          Effect.orDie,
          Effect.withSpan("ActivityQueries.list")
        ),
      });
    })
  );
}
