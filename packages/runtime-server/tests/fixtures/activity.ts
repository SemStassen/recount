import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityId, generateUUID } from "@recount/kernel";
import type { DateTime } from "effect";

import type { WorkspaceFixture } from "./workspace.ts";

export type ActivityFixture = ReturnType<typeof makeActivityFixture>;

/** Construct an Activity in a Workspace without persisting it. */
export const makeActivityFixture = ({
  workspace,
  name = "Test activity",
  archivedAt = null,
}: {
  readonly workspace: WorkspaceFixture;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) => ({
  _tag: "Activity" as const,
  workspaceId: workspace.id,
  ...Activity.make({
    id: ActivityId.make(generateUUID()),
    name: ActivityName.make(name),
    archivedAt,
  }),
});
