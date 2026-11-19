import { ActivityId, generateUuid } from "@recount/kernel";

import { Activity, ActivityName } from "#activity";

export type ActivityFixtureInput = Partial<Omit<Activity, "name">> & {
  readonly name?: string;
};

/** An Activity, with defaults for everything a test or seed does not set. */
export const makeActivityFixture = ({
  name = "Test activity",
  ...activity
}: ActivityFixtureInput = {}) =>
  Activity.make({
    id: ActivityId.make(generateUuid()),
    name: ActivityName.make(name),
    ...activity,
  });
