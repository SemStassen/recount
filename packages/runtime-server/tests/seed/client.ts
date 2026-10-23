import { clientsTable, Database } from "@recount/db";
import { Client, ClientName } from "@recount/domain/client";
import { ClientRow } from "@recount/domain/client/ports";
import type { Workspace } from "@recount/domain/workspace";
import { ClientId, generateUUID } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

/** Store a Client in a Workspace through the row schema its repository uses. */
export const seedClient = Effect.fn("seedClient")(function* ({
  workspace,
  name = "Test client",
  archivedAt = null,
}: {
  readonly workspace: Workspace;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) {
  const database = yield* Database;

  const client = Client.make({
    id: ClientId.make(generateUUID()),
    name: ClientName.make(name),
    archivedAt,
  });

  yield* database.drizzle
    .insert(clientsTable)
    .values({
      ...(yield* Schema.encodeEffect(ClientRow)(client).pipe(Effect.orDie)),
      workspaceId: workspace.id,
    })
    .execute();

  return client;
});
