import { ScreenObservationFailedError } from "@recount/interface/platform";
import type { ScreenObservationAdapter } from "@recount/interface/platform";
import type { Schema } from "effect";
import { Effect } from "effect";

import type { DesktopPreloadApi } from "../ipc-contract.ts";
import { screenObservationIpc } from "./ipc-contract.ts";

const invoke = <A, E, Encoded extends Schema.Json>(
  operation: (
    bridge: DesktopPreloadApi["screenObservation"]
  ) => Promise<Encoded>,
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
export const screenObservationDesktop = {
  getActivitySummary: (query = {}) =>
    invoke(
      async (bridge) => await bridge.getActivitySummary(query),
      screenObservationIpc.getActivitySummary
    ),
  getStatus: () =>
    invoke(
      async (bridge) => await bridge.getStatus(),
      screenObservationIpc.getStatus
    ),
  retryCapture: () =>
    invoke(
      async (bridge) => await bridge.retryCapture(),
      screenObservationIpc.retryCapture
    ),
  setCapturePreference: (preference) =>
    invoke(
      async (bridge) => await bridge.setCapturePreference(preference),
      screenObservationIpc.setCapturePreference
    ),
  syncSession: (authorization) =>
    invoke(
      async (bridge) => await bridge.syncSession(authorization),
      screenObservationIpc.syncSession
    ),
} satisfies ScreenObservationAdapter;
