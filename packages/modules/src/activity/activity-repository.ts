import type { RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ActivityNotFoundError } from "./activity-errors.ts";
import type { Activity } from "./activity.ts";

interface ActivityRepositoryShape {
  readonly insert: (
    activity: Activity
  ) => Effect.Effect<Activity, RepositoryError.Unexpected>;
  readonly update: (
    activity: Activity
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected
  >;
  readonly delete: (
    activity: Activity
  ) => Effect.Effect<void, ActivityNotFoundError | RepositoryError.Unexpected>;
}

export class ActivityRepository extends Context.Service<
  ActivityRepository,
  ActivityRepositoryShape
>()("@recount/activity/ActivityRepository") {}
