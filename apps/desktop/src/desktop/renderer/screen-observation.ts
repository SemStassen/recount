import { ScreenObservationFailedError } from "@recount/interface/platform";
import type {
  ActivitySummaryQuery,
  ScreenObservation,
} from "@recount/interface/platform";
import type { Schema } from "effect";
import { DateTime, Effect } from "effect";

import type { DesktopBridge } from "../bridge/desktop-bridge.ts";
import { screenObservationIpc } from "../bridge/screen-observation-ipc.ts";

const invoke = <A, E, Encoded extends Schema.Json>(
  operation: (bridge: DesktopBridge["screenObservation"]) => Promise<Encoded>,
  operationContract: {
    readonly decode: (raw: Schema.Json) => Effect.Effect<A, E>;
  }
) =>
  Effect.gen(function* () {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      return yield* Effect.die(
        new Error("The desktop preload bridge is missing.")
      );
    }

    const raw = yield* Effect.tryPromise(
      async () => await operation(bridge.screenObservation)
    ).pipe(
      Effect.tapError(Effect.logError),
      Effect.mapError(() => new ScreenObservationFailedError({}))
    );

    return yield* operationContract.decode(raw);
  });

/** Adapts the desktop preload bridge to the shared capability contract. */
export const desktopScreenObservation = {
  getActivitySummary: (query: ActivitySummaryQuery) =>
    invoke(
      async (bridge) =>
        await bridge.getActivitySummary({
          query: {
            start: DateTime.formatIso(query.start),
            end: DateTime.formatIso(query.end),
          },
        }),
      screenObservationIpc.getActivitySummary
    ),
  getCaptureStatus: () =>
    invoke(
      async (bridge) => await bridge.getCaptureStatus(),
      screenObservationIpc.getCaptureStatus
    ),
  retryScreenpipeStartup: () =>
    invoke(
      async (bridge) => await bridge.retryScreenpipeStartup(),
      screenObservationIpc.retryScreenpipeStartup
    ),
  setCapturePreference: (preference) =>
    invoke(
      async (bridge) => await bridge.setCapturePreference({ preference }),
      screenObservationIpc.setCapturePreference
    ),
} satisfies ScreenObservation;
