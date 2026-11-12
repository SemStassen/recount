import { Database, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceName } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

import { inWriteOrder } from "./write-order.ts";

/** Store a Workspace with no members; people and authority are seeded explicitly. */
export const seedWorkspace = Effect.fnUntraced(function* ({
  name = "Test workspace",
  slug,
}: {
  readonly name?: string;
  readonly slug?: string;
} = {}) {
  const database = yield* Database;
  const id = WorkspaceId.make(generateUuid());

  const workspace = Workspace.make({
    id,
    name: WorkspaceName.make(name),
    slug: Slug.make(slug ?? `test-${id}`),
  });

  yield* inWriteOrder(
    workspace.id,
    database.drizzle.insert(workspacesTable).values(workspace).execute()
  );

  return workspace;
});
