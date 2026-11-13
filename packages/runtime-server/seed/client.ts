import { clientsTable, Database } from "@recount/db";
import { Client, ClientName } from "@recount/domain/client";
import type { Workspace } from "@recount/domain/workspace";
import { ClientId, generateUuid, Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import { ClientRow } from "#capabilities/client/adapters";

/** Store a Client in a Workspace through the row schema of its repository. Unset fields take the domain defaults. */
export const seedClient = Effect.fnUntraced(function* ({
  workspace,
  name = "Test client",
  ...overrides
}: {
  readonly workspace: Workspace;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const client = Client.make({
    id: ClientId.make(generateUuid()),
    name: ClientName.make(name),
    ...overrides,
  });

  const row = yield* Schema.encodeEffect(ClientRow)(client).pipe(Effect.orDie);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(clientsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return client;
});
