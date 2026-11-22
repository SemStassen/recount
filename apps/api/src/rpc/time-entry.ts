import { TimeEntryRpcs } from "@recount/protocol/rpc";
import { TimeEntryQueries } from "@recount/runtime-server/time-entry";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const timeEntryRpcHandlersLayer = TimeEntryRpcs.toLayer({
  "time-entry/list": Effect.fn("Rpc.TimeEntry.list")(function* (payload) {
    const timeEntryQueries = yield* TimeEntryQueries;

    return yield* timeEntryQueries.list(payload);
  }, withWorkspaceExecution),
});
