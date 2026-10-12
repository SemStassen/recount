import type { ActivityId, RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ActivityNotFoundError } from "./activity-errors.ts";
import type { Activity } from "./activity.ts";

interface ActivityLookupRepositoryShape {
  readonly getById: (
    id: ActivityId
  ) => Effect.Effect<
    Activity,
    ActivityNotFoundError | RepositoryError.Unexpected
  >;
}

/**
 * Workspace-scoped facts for command-side reference checks, without write access.
 * Call inside Transaction.run. A found entity must remain protected from
 * concurrent modification or deletion until the outer transaction completes.
 */
export class ActivityLookupRepository extends Context.Service<
  ActivityLookupRepository,
  ActivityLookupRepositoryShape
>()("@recount/activity/ActivityLookupRepository") {}
