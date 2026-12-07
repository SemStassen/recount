import { Database, activitiesTable } from "@recount/db";
import type { Activity } from "@recount/domain/activity";
import { ActivityNotFoundError } from "@recount/domain/activity";
import { ActivityId, requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ActivityRow } from "./activity-row.ts";

interface ActivityQueriesShape {
  readonly getById: (
    id: ActivityId
  ) => Effect.Effect<Activity, AuthorizationError | ActivityNotFoundError>;
  readonly list: Effect.Effect<ReadonlyArray<Activity>, AuthorizationError>;
}

export class ActivityQueries extends Context.Service<
  ActivityQueries,
  ActivityQueriesShape
>()("@recount/runtime-server/activity/ActivityQueries") {
  static readonly layer = Layer.effect(
    ActivityQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const getActivity = SqlSchema.findOneOption({
        Request: ActivityId,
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
          yield* requirePermission(workspaceActor, "activity:read");

          return yield* getActivity(id).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new ActivityNotFoundError({ activityId: id })
              )
            )
          );
        }),
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "activity:read");

          return yield* listActivities().pipe(Effect.orDie);
        }).pipe(Effect.withSpan("ActivityQueries.list")),
      });
    })
  );
}
