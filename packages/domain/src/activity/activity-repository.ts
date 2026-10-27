import { Context } from "effect";
import type { Effect } from "effect";

import type {
  ActivityInUseError,
  ActivityNotFoundError,
} from "./activity-errors.ts";
import type { Activity } from "./activity.ts";

interface ActivityRepositoryShape {
  readonly insert: (activity: Activity) => Effect.Effect<Activity>;
  readonly update: (
    activity: Activity
  ) => Effect.Effect<Activity, ActivityNotFoundError>;
  readonly delete: (
    activity: Activity
  ) => Effect.Effect<void, ActivityInUseError | ActivityNotFoundError>;
}

export class ActivityRepository extends Context.Service<
  ActivityRepository,
  ActivityRepositoryShape
>()("@recount/activity/ActivityRepository") {}
