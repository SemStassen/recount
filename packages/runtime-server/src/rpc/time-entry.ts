import { TimeEntryRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { TimeEntryQueries } from "#capabilities/time-entry";

import { withWorkspaceExecution } from "../execution/request-execution.ts";

export const timeEntryRpcHandlersLayer = TimeEntryRpcs.toLayer({
  "time-entry/list": Effect.fn("Rpc.TimeEntry.list")(function* (payload) {
    const timeEntryQueries = yield* TimeEntryQueries;

    return yield* timeEntryQueries.list(payload);
  }, withWorkspaceExecution),
});
