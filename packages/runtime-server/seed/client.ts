import {
  clientsTable,
  Database,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import { Client, ClientName } from "@recount/domain/client";
import { ClientRow } from "@recount/domain/client/ports";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceId } from "@recount/kernel";
import { ClientId, generateUuid } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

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

  const client = Client.make({
    id: ClientId.make(generateUuid()),
    name: ClientName.make(name),
    ...overrides,
  });

  const row = yield* Schema.encodeEffect(ClientRow)(client).pipe(Effect.orDie);

  yield* database.drizzle
    .insert(clientsTable)
    .values({
      id: row.id,
      workspaceId: workspace.id,
      name: row.name,
      archivedAt: row.archivedAt,
    } satisfies typeof ClientRow.Encoded & {
      readonly workspaceId: WorkspaceId;
    })
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({ workspaceId: workspace.id })
      )
    );

  return client;
});
