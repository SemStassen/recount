import { activitiesTable, Database } from "@recount/db";
import { makeActivitySeed } from "@recount/domain/seed/activity";
import type { ActivitySeedInput } from "@recount/domain/seed/activity";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ActivityRow } from "#capabilities/activity/adapters";

/** Store an Activity in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeActivitySeed`. */
export const seedActivity = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ActivitySeedInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const activity = makeActivitySeed(input);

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
