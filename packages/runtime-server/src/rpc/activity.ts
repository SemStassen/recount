import { ActivityRpcs } from "@recount/protocol/rpc/activity";
import { Effect } from "effect";

import { ActivityQueries } from "#capabilities/activity";
import { withWorkspaceExecution } from "#execution";

export const activityRpcHandlersLayer = ActivityRpcs.toLayer({
  "activity/get": Effect.fn("Rpc.Activity.get")(function* (payload) {
    const activityQueries = yield* ActivityQueries;

    return yield* activityQueries.getById(payload.id);
  }, withWorkspaceExecution),
  "activity/list": Effect.fn("Rpc.Activity.list")(function* () {
    const activityQueries = yield* ActivityQueries;

    return yield* activityQueries.list;
  }, withWorkspaceExecution),
});
