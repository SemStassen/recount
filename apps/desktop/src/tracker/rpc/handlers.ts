import {
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
} from "@recount/interface/platform";
import { Effect } from "effect";

import { TrackerRpc } from "../../shared/tracker-connection/rpc-contract.ts";
import { Tracker } from "../tracker.ts";
import type { TrackerError } from "../tracker.ts";
import { RpcShutdown } from "./shutdown.ts";

const historyError = (error: TrackerError) => {
  switch (error.reason) {
    case "historyUnavailableWhilePaused": {
      return new ScreenObservationHistoryUnavailableError({ reason: "paused" });
    }

    case "screenpipeUnavailable": {
      return new ScreenObservationHistoryUnavailableError({
        reason: "screenpipeFailed",
      });
    }

    case "shuttingDown":
    case "queryCancelled": {
      return new ScreenObservationFailedError();
    }

    default: {
      return error.reason satisfies never;
    }
  }
};

const recover = <A, E>(operation: Effect.Effect<A, E>) =>
  operation.pipe(
    Effect.catchCause((cause) =>
      Effect.logError("[tracker] RPC operation failed.", cause).pipe(
        Effect.andThen(Effect.fail(new ScreenObservationFailedError()))
      )
    )
  );

export const TrackerRpcHandlersLayer = TrackerRpc.toLayer(
  Effect.gen(function* () {
    const tracker = yield* Tracker;
    const shutdown = yield* RpcShutdown;

    return {
      getCaptureStatus: () => recover(tracker.getCaptureStatus),
      setCapturePreference: ({ preference }) =>
        recover(tracker.setCapturePreference(preference)),
      retryScreenpipeStartup: () => recover(tracker.retryScreenpipeStartup),
      getActivitySummary: ({ query }) =>
        tracker.getActivitySummary(query).pipe(Effect.mapError(historyError)),
      shutdown: () =>
        recover(tracker.shutdown).pipe(Effect.andThen(shutdown.request)),
    };
  })
);
