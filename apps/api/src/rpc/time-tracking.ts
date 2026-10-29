import { TimeTrackingRpcs } from "@recount/protocol/rpc/v1";
import { TimeEntryNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { TimeTrackingQueries } from "@recount/runtime-server/time-tracking";
import { Effect, Option } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const timeTrackingRpcHandlersLayer = TimeTrackingRpcs.toLayer({
  "v1/time-tracking/get-active-timer": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.getActiveTimer")(function* () {
      const timeTrackingQueries = yield* TimeTrackingQueries;
      const maybeTimer = yield* timeTrackingQueries.getActiveTimer;

      return Option.getOrNull(maybeTimer);
    })
  ),
  "v1/time-tracking/get-time-entry": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.getTimeEntry")(
      function* (payload) {
        const timeTrackingQueries = yield* TimeTrackingQueries;

        return yield* timeTrackingQueries.getTimeEntry(payload.id);
      },
      Effect.catchTags({
        "time-tracking/TimeEntryNotFoundError": () =>
          Effect.fail(new TimeEntryNotFoundError()),
      })
    )
  ),
  "v1/time-tracking/list-time-entries": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.listTimeEntries")(function* () {
      const timeTrackingQueries = yield* TimeTrackingQueries;

      return yield* timeTrackingQueries.listTimeEntries;
    })
  ),
  "v1/time-tracking/list-time-entry-totals": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.listTimeEntryTotals")(function* (payload) {
      const timeTrackingQueries = yield* TimeTrackingQueries;

      return yield* timeTrackingQueries.listTimeEntryTotals(payload);
    })
  ),
});
