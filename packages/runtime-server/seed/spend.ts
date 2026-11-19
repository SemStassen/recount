import { Database, spendsTable } from "@recount/db";
import { makeSpendFixture } from "@recount/domain/fixtures/spend";
import type { SpendFixtureInput } from "@recount/domain/fixtures/spend";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { SpendRow } from "#capabilities/spend/adapters";

/** Store a Spend in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeSpendFixture`. */
export const seedSpend = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & SpendFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const spend = makeSpendFixture(input);

  const row = yield* Schema.encodeEffect(SpendRow)(spend);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(spendsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return spend;
});
