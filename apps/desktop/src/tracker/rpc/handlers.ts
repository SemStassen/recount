import {
  ScreenObservationFailedError,
  ScreenObservationAuthorizationRequiredError,
  ScreenObservationHistoryUnavailableError,
} from "@recount/interface/platform";
import { Effect } from "effect";

import { TrackerRpcs } from "../../connection/protocol.ts";
import { TrackerCoordinator } from "../coordinator.ts";
import type { TrackerError } from "../coordinator.ts";
import { TrackerShutdown } from "./shutdown.ts";

const historyError = (error: TrackerError) => {
  switch (error.reason) {
    case "authorizationRequired": {
      return new ScreenObservationAuthorizationRequiredError();
    }

    case "historyUnavailableWhilePaused": {
      return new ScreenObservationHistoryUnavailableError({ reason: "paused" });
    }

    case "collectorUnavailable": {
      return new ScreenObservationHistoryUnavailableError({
        reason: "collectorFailed",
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

export const TrackerRpcHandlersLayer = TrackerRpcs.toLayer(
  Effect.gen(function* () {
    const coordinator = yield* TrackerCoordinator;
    const shutdown = yield* TrackerShutdown;

    return {
      getStatus: () => recover(coordinator.getStatus),
      setCapturePreference: ({ preference }) =>
        recover(coordinator.setCapturePreference(preference)),
      updateAuthorization: ({ authorization: state, credential }) =>
        recover(coordinator.updateAuthorization(state, credential)),
      retryCollector: () => recover(coordinator.retryCollector),
      getActivitySummary: ({ query }) =>
        coordinator
          .getActivitySummary(query)
          .pipe(Effect.mapError(historyError)),
      shutdown: () =>
        recover(coordinator.shutdown).pipe(Effect.andThen(shutdown.request)),
    };
  })
);
