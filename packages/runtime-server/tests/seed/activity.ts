import { activitiesTable, Database } from "@recount/db";
import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceId } from "@recount/kernel";
import { ActivityId, generateUUID } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

/** Store an Activity in a Workspace through the row schema its repository uses; unset fields take the domain defaults. */
export const seedActivity = Effect.fn("seedActivity")(function* ({
  workspace,
  name = "Test activity",
  ...overrides
}: {
  readonly workspace: Workspace;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) {
  const database = yield* Database;

  const activity = Activity.make({
    id: ActivityId.make(generateUUID()),
    name: ActivityName.make(name),
    ...overrides,
  });

  const row = yield* Schema.encodeEffect(ActivityRow)(activity).pipe(
    Effect.orDie
  );

  yield* database.drizzle
    .insert(activitiesTable)
    .values({
      id: row.id,
      workspaceId: workspace.id,
      name: row.name,
      archivedAt: row.archivedAt,
    } satisfies typeof ActivityRow.Encoded & {
      readonly workspaceId: WorkspaceId;
    })
    .execute();

  return activity;
});
