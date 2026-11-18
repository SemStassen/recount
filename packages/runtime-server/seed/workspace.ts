import { Database, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceName } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId, Transaction } from "@recount/kernel";
import { Effect } from "effect";

/** Store a Workspace with no members; people and authority are seeded explicitly. */
export const seedWorkspace = Effect.fnUntraced(function* ({
  name = "Test workspace",
  slug,
}: {
  readonly name?: string;
  readonly slug?: string;
} = {}) {
  const database = yield* Database;
  const transaction = yield* Transaction;
  const id = WorkspaceId.make(generateUuid());

  const workspace = Workspace.make({
    logoFileId: null,
    id,
    name: WorkspaceName.make(name),
    slug: Slug.make(slug ?? `test-${id}`),
  });

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle.insert(workspacesTable).values(workspace).execute()
  );

  return workspace;
});
