import { activitiesTable, Database } from "@recount/db";
import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import type { Workspace } from "@recount/domain/workspace";
import { ActivityId, generateUUID } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

/** Store an Activity in a Workspace through the row schema its repository uses. */
export const seedActivity = Effect.fn("seedActivity")(function* ({
  workspace,
  name = "Test activity",
  archivedAt = null,
}: {
  readonly workspace: Workspace;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) {
  const database = yield* Database;

  const activity = Activity.make({
    id: ActivityId.make(generateUUID()),
    name: ActivityName.make(name),
    archivedAt,
  });

  yield* database.drizzle
    .insert(activitiesTable)
    .values({
      ...(yield* Schema.encodeEffect(ActivityRow)(activity).pipe(Effect.orDie)),
      workspaceId: workspace.id,
    })
    .execute();

  return activity;
});
