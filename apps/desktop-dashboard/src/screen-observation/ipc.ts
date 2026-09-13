import type {
  TrackerConnectionService,
  TrackerTransportError,
} from "@recount/desktop-tracker/transport";
import {
  ActivitySummaryQuery,
  CapturePreference,
  ScreenObservationAuthorization,
} from "@recount/interface/platform";
import { Effect, Schema } from "effect";

import { screenObservationIpc } from "./ipc-contract.ts";

const failedReply = {
  ok: false,
  error: { _tag: "platform/ScreenObservationFailedError" },
} as const;

const recoverTransport = <A, R>(
  message: string,
  operation: Effect.Effect<A, TrackerTransportError, R>
): Effect.Effect<A | typeof failedReply, never, R> =>
  operation.pipe(
    Effect.catchTag("desktop/TrackerTransportError", (cause) =>
      Effect.logError(message, cause).pipe(Effect.as(failedReply))
    )
  );

/** Validates renderer payloads and proxies them to the independent tracker. */
export const createScreenObservationIpcHandlers = (
  tracker: TrackerConnectionService
) => ({
  [screenObservationIpc.getActivitySummary]: (query: unknown = {}) =>
    recoverTransport(
      "[desktop] tracker history request failed.",
      Schema.decodeUnknownEffect(ActivitySummaryQuery)(query).pipe(
        Effect.orDie,
        Effect.flatMap((decoded) =>
          tracker.call({
            method: "getActivitySummary",
            payload: { query: decoded },
          })
        )
      )
    ),
  [screenObservationIpc.getStatus]: () =>
    recoverTransport(
      "[desktop] tracker status request failed.",
      tracker.call({ method: "getStatus", payload: {} })
    ),
  [screenObservationIpc.retryCollector]: () =>
    recoverTransport(
      "[desktop] tracker retry request failed.",
      tracker.call({ method: "retryCollector", payload: {} })
    ),
  [screenObservationIpc.setCapturePreference]: (preference: unknown) =>
    recoverTransport(
      "[desktop] tracker preference request failed.",
      Schema.decodeUnknownEffect(CapturePreference)(preference).pipe(
        Effect.orDie,
        Effect.flatMap((decoded) =>
          tracker.call({
            method: "setCapturePreference",
            payload: { preference: decoded },
          })
        )
      )
    ),
  [screenObservationIpc.updateAuthorization]: (authorization: unknown) =>
    recoverTransport(
      "[desktop] tracker authorization request failed.",
      Schema.decodeUnknownEffect(ScreenObservationAuthorization)(
        authorization
      ).pipe(
        Effect.orDie,
        Effect.flatMap((decoded) =>
          tracker.call({
            method: "updateAuthorization",
            payload: { authorization: decoded },
          })
        )
      )
    ),
});
