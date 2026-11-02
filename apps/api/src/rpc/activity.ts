import { ActivityRpcs } from "@recount/protocol/rpc/v1";
import { ActivityNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ActivityQueries } from "@recount/runtime-server/activity";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const activityRpcHandlersLayer = ActivityRpcs.toLayer({
  "v1/activity/get": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.get")(
      function* (payload) {
        const activityQueries = yield* ActivityQueries;

        return yield* activityQueries.getById(payload.id);
      },
      Effect.catchTags({
        "activity/ActivityNotFoundError": () =>
          Effect.fail(ActivityNotFoundError.make()),
      })
    )
  ),
  "v1/activity/list": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.list")(function* () {
      const activityQueries = yield* ActivityQueries;

      return yield* activityQueries.list;
    })
  ),
});
