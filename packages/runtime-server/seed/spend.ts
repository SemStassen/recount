import { Database, spendsTable } from "@recount/db";
import { makeSpendSeed } from "@recount/domain/seed/spend";
import type { SpendSeedInput } from "@recount/domain/seed/spend";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { SpendRow } from "#capabilities/spend/adapters";

/** Store a Spend in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeSpendSeed`. */
export const seedSpend = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & SpendSeedInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const spend = makeSpendSeed(input);

  const row = yield* Schema.encodeEffect(SpendRow)(spend);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(spendsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return spend;
});
