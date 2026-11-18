import { ActivityId, generateUuid } from "@recount/kernel";

import { Activity, ActivityName } from "#activity";

export type ActivitySeedInput = Partial<Omit<Activity, "name">> & {
  readonly name?: string;
};

/** An Activity, with defaults for everything a test or seed does not set. */
export const makeActivitySeed = ({
  name = "Test activity",
  ...activity
}: ActivitySeedInput = {}) =>
  Activity.make({
    id: ActivityId.make(generateUuid()),
    name: ActivityName.make(name),
    ...activity,
  });
