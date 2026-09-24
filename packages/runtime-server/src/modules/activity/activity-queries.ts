import { Database, activitiesTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type { ActivityId, RepositoryError } from "@recount/kernel";
import type { Activity } from "@recount/modules/activity";
import { ActivityNotFoundError } from "@recount/modules/activity";
import { ActivityRow } from "@recount/modules/activity/composition";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

interface ActivityQueriesShape {
  readonly get: (
    id: ActivityId
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected
  >;
  readonly list: () => Effect.Effect<
    ReadonlyArray<Activity>,
    RepositoryError.Unexpected
  >;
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
        get: Effect.fn("ActivityQueries.get")(function* (id) {
          return yield* getActivity(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () =>
                new ActivityNotFoundError({ activityId: id }),
            })
          );
        }),
        list: Effect.fn("ActivityQueries.list")(function* () {
          return yield* listActivities().pipe(mapSqlSchemaErrors);
        }),
      });
    })
  );
}
