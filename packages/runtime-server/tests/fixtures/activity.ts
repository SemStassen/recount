import { Activity, ActivityName } from "@recount/domain/activity";
import { ActivityId, generateUUID } from "@recount/kernel";
import type { DateTime } from "effect";

/** Construct an Activity without persisting it; `Given.Activity` places it in a Workspace. */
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
