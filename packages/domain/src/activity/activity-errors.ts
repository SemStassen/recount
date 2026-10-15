import { ActivityId } from "@recount/kernel";
import { Schema } from "effect";

export class ActivityNotFoundError extends Schema.TaggedError<ActivityNotFoundError>()(
  "activity/ActivityNotFoundError",
  { activityId: ActivityId }
) {}
