import {
  Database,
  workspacesTable,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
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
  const id = WorkspaceId.make(generateUuid());

  const workspace = Workspace.make({
    id,
    name,
    slug: Slug.make(slug ?? `test-${id}`),
  });

  yield* database.drizzle
    .insert(workspacesTable)
    .values({
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      logoFileId: workspace.logoFileId,
    } satisfies Workspace)
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({ workspaceId: workspace.id })
      )
    );

  return workspace;
});
