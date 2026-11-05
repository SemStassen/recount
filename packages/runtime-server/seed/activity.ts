import {
  activitiesTable,
  Database,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceId } from "@recount/kernel";
import { ActivityId, generateUuid } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

/** Store an Activity in a Workspace through the row schema of its repository. Unset fields take the domain defaults. */
export const seedActivity = Effect.fnUntraced(function* ({
  workspace,
  name = "Test activity",
  ...overrides
}: {
  readonly workspace: Workspace;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) {
  const database = yield* Database;

  const activity = Activity.make({
    id: ActivityId.make(generateUuid()),
    name: ActivityName.make(name),
    ...overrides,
  });

  const row = yield* Schema.encodeEffect(ActivityRow)(activity).pipe(
    Effect.orDie
  );

  yield* database.drizzle
    .insert(activitiesTable)
    .values({
      id: row.id,
      workspaceId: workspace.id,
      name: row.name,
      archivedAt: row.archivedAt,
    } satisfies typeof ActivityRow.Encoded & {
      readonly workspaceId: WorkspaceId;
    })
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({ workspaceId: workspace.id })
      )
    );

  return activity;
});
