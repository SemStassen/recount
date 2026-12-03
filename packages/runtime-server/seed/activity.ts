import { activitiesTable, Database } from "@recount/db";
import { makeActivityFixture } from "@recount/domain/fixtures/activity";
import type { ActivityFixtureInput } from "@recount/domain/fixtures/activity";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ActivityRow } from "#capabilities/activity/adapters";

/** Store an Activity in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeActivityFixture`. */
export const seedActivity = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ActivityFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const activity = makeActivityFixture(input);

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
