import { activitiesTable, Database } from "@recount/db";
import { Activity, ActivityName } from "@recount/domain/activity";
import type { Workspace } from "@recount/domain/workspace";
import { ActivityId, generateUuid, Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import { ActivityRow } from "#capabilities/activity/adapters";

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
  const transaction = yield* Transaction;

  const activity = Activity.make({
    id: ActivityId.make(generateUuid()),
    name: ActivityName.make(name),
    ...overrides,
  });

  const row = yield* Schema.encodeEffect(ActivityRow)(activity).pipe(
    Effect.orDie
  );

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(activitiesTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return activity;
});
