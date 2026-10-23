import { activitiesTable } from "@recount/db";
import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import type { Workspace } from "@recount/domain/workspace";
import { ActivityId, generateUUID } from "@recount/kernel";
import { Schema } from "effect";
import type { DateTime } from "effect";

import { given } from "./given.ts";

/** Construct an Activity without persisting it; `givenActivity` places it in a Workspace. */
export const makeActivityFixture = ({
  name = "Test activity",
  archivedAt = null,
}: {
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
} = {}) =>
  Activity.make({
    id: ActivityId.make(generateUUID()),
    name: ActivityName.make(name),
    archivedAt,
  });

export const givenActivity = ({
  workspace,
  activity,
}: {
  readonly workspace: Workspace;
  readonly activity: Activity;
}) =>
  given(activitiesTable, {
    ...Schema.encodeSync(ActivityRow)(activity),
    workspaceId: workspace.id,
  });
