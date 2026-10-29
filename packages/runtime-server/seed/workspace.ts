import { billingSettingsTable, Database, workspacesTable } from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

/**
 * Store a Workspace with no members and its Billing Settings. People and
 * authority are seeded explicitly.
 */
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
    .execute();

  yield* database.drizzle
    .insert(billingSettingsTable)
    .values({ workspaceId: workspace.id, currency: "EUR" })
    .execute();

  return workspace;
});
