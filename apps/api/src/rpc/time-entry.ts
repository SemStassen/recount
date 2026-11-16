import { TimeEntryRpcs } from "@recount/protocol/rpc/v1";
import { TimeEntryQueries } from "@recount/runtime-server/time-entry";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const timeEntryRpcHandlersLayer = TimeEntryRpcs.toLayer({
  "v1/time-entry/list": Effect.fn("Rpc.TimeEntry.list")(function* (payload) {
    const timeEntryQueries = yield* TimeEntryQueries;

    return yield* timeEntryQueries.list(payload);
  }, withWorkspaceExecution),
  "v1/time-entry/list-report-time": Effect.fn("Rpc.TimeEntry.listReportTime")(
    function* (payload) {
      const timeEntryQueries = yield* TimeEntryQueries;

      return yield* timeEntryQueries.listReportTime(payload);
    },
    withWorkspaceExecution
  ),
  "v1/time-entry/list-for-export": Effect.fn("Rpc.TimeEntry.listForExport")(
    function* (payload) {
      const timeEntryQueries = yield* TimeEntryQueries;

      return yield* timeEntryQueries.listForExport(payload);
    },
    withWorkspaceExecution
  ),
});
