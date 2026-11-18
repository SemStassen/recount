import { clientsTable, Database } from "@recount/db";
import { makeClientSeed } from "@recount/domain/seed/client";
import type { ClientSeedInput } from "@recount/domain/seed/client";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ClientRow } from "#capabilities/client/adapters";

/** Store a Client in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeClientSeed`. */
export const seedClient = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ClientSeedInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const client = makeClientSeed(input);

  const row = yield* Schema.encodeEffect(ClientRow)(client).pipe(Effect.orDie);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(clientsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return client;
});
