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

/**
 * Workspace-scoped reads for reference checks in commands. It cannot write.
 * Call it inside Transaction.run. The implementation must protect a found entity
 * from concurrent changes and deletes until the outer transaction ends.
 */
export class ActivityLookupRepository extends Context.Service<
  ActivityLookupRepository,
  ActivityLookupRepositoryShape
>()("@recount/activity/ActivityLookupRepository") {}
