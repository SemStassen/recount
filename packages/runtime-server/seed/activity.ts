import { activitiesTable, Database } from "@recount/db";
import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import type { Workspace } from "@recount/domain/workspace";
import { ActivityId, generateUuid } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import { inWriteOrder } from "./write-order.ts";

/** Store an Activity in a Workspace through the row schema of its repository. Unset fields take the domain defaults. */
export const seedActivity = Effect.fnUntraced(function* ({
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
    id: ActivityId.make(generateUuid()),
    name: ActivityName.make(name),
    ...overrides,
  });

  const row = yield* Schema.encodeEffect(ActivityRow)(activity).pipe(
    Effect.orDie
  );

  yield* inWriteOrder(
    workspace.id,
    database.drizzle
      .insert(activitiesTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return activity;
});
