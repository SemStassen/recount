import { Database, workspacesTable } from "@recount/db";
import type { HourlyRate } from "@recount/domain/billing";
import { Workspace, workspaceDefaults } from "@recount/domain/workspace";
import { WorkspaceRow } from "@recount/domain/workspace/ports";
import { generateUUID, Slug, WorkspaceId } from "@recount/kernel";
import { Effect, Schema } from "effect";

/** Store a Workspace with no members through the row schema of its repository; people and authority are seeded explicitly. */
export const seedWorkspace = Effect.fnUntraced(function* ({
  name = "Test workspace",
  slug,
  hourlyRate = workspaceDefaults.hourlyRate,
}: {
  readonly name?: string;
  readonly slug?: string;
  readonly hourlyRate?: HourlyRate | null;
} = {}) {
  const database = yield* Database;
  const id = WorkspaceId.make(generateUUID());

  const workspace = Workspace.make({
    id,
    name,
    slug: Slug.make(slug ?? `test-${id}`),
    currency: workspaceDefaults.currency,
    hourlyRate,
  });

  const row = yield* Schema.encodeEffect(WorkspaceRow)(workspace).pipe(
    Effect.orDie
  );

  yield* database.drizzle
    .insert(workspacesTable)
    .values(row satisfies typeof WorkspaceRow.Encoded)
    .execute();

  return workspace;
});
