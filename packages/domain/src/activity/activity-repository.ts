import type { WorkspaceWriteOrder, ActivityId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type {
  ActivityInUseError,
  ActivityNotFoundError,
} from "./activity-errors.ts";
import type { Activity } from "./activity.ts";

interface ActivityRepositoryShape {
  readonly getById: (
    id: ActivityId
  ) => Effect.Effect<Activity, ActivityNotFoundError, WorkspaceWriteOrder>;
  readonly insert: (
    activity: Activity
  ) => Effect.Effect<Activity, never, WorkspaceWriteOrder>;
  readonly update: (
    activity: Activity
  ) => Effect.Effect<Activity, never, WorkspaceWriteOrder>;
  readonly delete: (
    activity: Activity
  ) => Effect.Effect<void, ActivityInUseError, WorkspaceWriteOrder>;
}

export class ActivityRepository extends Context.Service<
  ActivityRepository,
  ActivityRepositoryShape
>()("@recount/domain/activity/ActivityRepository") {}
