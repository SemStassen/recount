import { Database, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceName } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId, Transaction } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { WorkspaceRow } from "#capabilities/workspace/adapters";

/** Store a Workspace with no Workspace Members; people and authority are seeded explicitly. */
export const seedWorkspace = Effect.fnUntraced(function* ({
  name = "Test workspace",
  slug,
  timeZone = "UTC",
}: {
  readonly name?: string;
  readonly slug?: string;
  readonly timeZone?: string;
} = {}) {
  const database = yield* Database;
  const transaction = yield* Transaction;
  const id = WorkspaceId.make(generateUuid());

  const workspace = Workspace.make({
    logoFileId: null,
    id,
    name: WorkspaceName.make(name),
    slug: Slug.make(slug ?? `test-${id}`),
    timeZone: DateTime.zoneMakeNamedUnsafe(timeZone),
  });

  const row = yield* Schema.encodeEffect(WorkspaceRow)(workspace);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle.insert(workspacesTable).values(row).execute()
  );

  return workspace;
});
