import { clientsTable, Database } from "@recount/db";
import { makeClientFixture } from "@recount/domain/fixtures/client";
import type { ClientFixtureInput } from "@recount/domain/fixtures/client";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ClientRow } from "#capabilities/client/adapters";

/** Store a Client in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeClientFixture`. */
export const seedClient = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ClientFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const client = makeClientFixture(input);

  const row = yield* Schema.encodeEffect(ClientRow)(client).pipe(Effect.orDie);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(clientsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return client;
});
