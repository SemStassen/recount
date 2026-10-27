import { ActivityId } from "@recount/kernel";
import { Schema } from "effect";

export class ActivityNotFoundError extends Schema.TaggedError<ActivityNotFoundError>()(
  "activity/ActivityNotFoundError",
  { activityId: ActivityId }
) {}

export class ActivityInUseError extends Schema.TaggedError<ActivityInUseError>()(
  "activity/ActivityInUseError",
  { activityId: ActivityId }
) {}
