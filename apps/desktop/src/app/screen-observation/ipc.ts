import { ScreenObservationFailedError } from "@recount/interface/platform";
import { Effect } from "effect";

import type {
  TrackerTransportError,
  TrackerConnectionShape,
} from "../../connection/client.ts";
import { screenObservationIpc } from "./ipc-contract.ts";

const recoverTransport = <A, E extends { readonly _tag: string }, R>(
  operation: Effect.Effect<A, E | TrackerTransportError, R>
) =>
  operation.pipe(
    Effect.catchTag("desktop/TrackerTransportError", (cause) =>
      Effect.fail(new ScreenObservationFailedError()).pipe(
        Effect.tapError(() =>
          Effect.logError("[desktop] tracker request failed.", cause)
        )
      )
    )
  );

/** Capability handlers return Effects; operation contracts own IPC encoding. */
export const createScreenObservationIpcHandlers = (
  tracker: TrackerConnectionShape
) => ({
  "screenObservation:getActivitySummary":
    screenObservationIpc.getActivitySummary.handle((query = {}) =>
      recoverTransport(tracker.getActivitySummary({ query }))
    ),
  "screenObservation:getStatus": screenObservationIpc.getStatus.handle(() =>
    recoverTransport(tracker.getStatus())
  ),
  "screenObservation:retryCapture": screenObservationIpc.retryCapture.handle(
    () => recoverTransport(tracker.retryCapture())
  ),
  "screenObservation:setCapturePreference":
    screenObservationIpc.setCapturePreference.handle((preference) =>
      recoverTransport(tracker.setCapturePreference({ preference }))
    ),
});
