import { Database, workspacesTable } from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import { generateUUID, Slug, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

/** Store a Workspace with no members; people and authority are seeded explicitly. */
export const seedWorkspace = Effect.fn("seedWorkspace")(function* ({
  name = "Test workspace",
  slug,
}: {
  readonly name?: string;
  readonly slug?: string;
} = {}) {
  const database = yield* Database;
  const id = WorkspaceId.make(generateUUID());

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
    } satisfies Workspace)
    .execute();

  return workspace;
});
