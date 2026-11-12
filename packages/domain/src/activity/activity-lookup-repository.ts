import type { ActivityId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ActivityNotFoundError } from "./activity-errors.ts";
import type { Activity } from "./activity.ts";

interface ActivityLookupRepositoryShape {
  readonly getById: (
    id: ActivityId
  ) => Effect.Effect<Activity, ActivityNotFoundError>;
}

export class ActivityLookupRepository extends Context.Service<
  ActivityLookupRepository,
  ActivityLookupRepositoryShape
>()("@recount/domain/activity/ActivityLookupRepository") {}
