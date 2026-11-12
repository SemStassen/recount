import { TimeEntryRpcs } from "@recount/protocol/rpc/v1";
import { TimeEntryNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { TimeEntryQueries } from "@recount/runtime-server/time-entry";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const timeEntryRpcHandlersLayer = TimeEntryRpcs.toLayer({
  "v1/time-entry/get": Effect.fn("Rpc.TimeEntry.get")(
    function* (payload) {
      const timeEntryQueries = yield* TimeEntryQueries;

      return yield* timeEntryQueries.getById(payload.id);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "time-entry/TimeEntryNotFoundError": () =>
        Effect.fail(new TimeEntryNotFoundError()),
    })
  ),
  "v1/time-entry/list": Effect.fn("Rpc.TimeEntry.list")(function* (payload) {
    const timeEntryQueries = yield* TimeEntryQueries;

    return yield* timeEntryQueries.list(payload);
  }, withWorkspaceExecution),
});
