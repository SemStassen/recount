import { ActivityRpcs } from "@recount/protocol/rpc";
import { ActivityNotFoundError } from "@recount/protocol/rpc/errors";
import { ActivityQueries } from "@recount/runtime-server/activity";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const activityRpcHandlersLayer = ActivityRpcs.toLayer({
  "activity/get": Effect.fn("Rpc.Activity.get")(
    function* (payload) {
      const activityQueries = yield* ActivityQueries;

      return yield* activityQueries.getById(payload.id);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "activity/ActivityNotFoundError": () =>
        Effect.fail(new ActivityNotFoundError()),
    })
  ),
  "activity/list": Effect.fn("Rpc.Activity.list")(function* () {
    const activityQueries = yield* ActivityQueries;

    return yield* activityQueries.list;
  }, withWorkspaceExecution),
});
