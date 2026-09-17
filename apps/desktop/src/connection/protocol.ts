import {
  ActivitySummary,
  ActivitySummaryQuery,
  CapturePreference,
  ScreenObservationStatus,
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
  ScreenRecordingPermissionRequiredError,
} from "@recount/interface/platform";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

const mutationError = Schema.Union([
  ScreenObservationFailedError,
  ScreenRecordingPermissionRequiredError,
]);

export class TrackerRpcs extends RpcGroup.make(
  Rpc.make("getStatus", {
    success: ScreenObservationStatus,
    error: ScreenObservationFailedError,
  }),
  Rpc.make("setCapturePreference", {
    payload: { preference: CapturePreference },
    success: ScreenObservationStatus,
    error: mutationError,
  }),
  Rpc.make("retryCapture", {
    success: ScreenObservationStatus,
    error: mutationError,
  }),
  Rpc.make("getActivitySummary", {
    payload: { query: ActivitySummaryQuery },
    success: ActivitySummary,
    error: Schema.Union([
      ScreenObservationFailedError,
      ScreenObservationHistoryUnavailableError,
    ]),
  }),
  Rpc.make("shutdown", {
    success: Schema.Void,
    error: ScreenObservationFailedError,
  })
) {}
