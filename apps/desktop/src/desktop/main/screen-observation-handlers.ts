import { ScreenObservationFailedError } from "@recount/interface/platform";
import { Effect } from "effect";

import type { TrackerConnectionShape } from "../../shared/tracker-connection/client.ts";
import type { TrackerTransportError } from "../../shared/tracker-connection/errors.ts";
import {
  screenObservationChannels,
  screenObservationIpc,
} from "../bridge/screen-observation-ipc.ts";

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
  [screenObservationChannels.getActivitySummary]:
    screenObservationIpc.getActivitySummary.handle((payload) =>
      recoverTransport(tracker.getActivitySummary(payload))
    ),
  [screenObservationChannels.getCaptureStatus]:
    screenObservationIpc.getCaptureStatus.handle(() =>
      recoverTransport(tracker.getCaptureStatus())
    ),
  [screenObservationChannels.retryScreenpipeStartup]:
    screenObservationIpc.retryScreenpipeStartup.handle(() =>
      recoverTransport(tracker.retryScreenpipeStartup())
    ),
  [screenObservationChannels.setCapturePreference]:
    screenObservationIpc.setCapturePreference.handle((payload) =>
      recoverTransport(tracker.setCapturePreference(payload))
    ),
});
