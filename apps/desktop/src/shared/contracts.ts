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

const mutationError = Schema.Union([
  ScreenObservationFailedError,
  ScreenRecordingPermissionRequiredError,
]);

/** Shared operation schemas for renderer IPC and tracker RPC. */
export const screenObservationContracts = {
  getActivitySummary: {
    payload: Schema.Struct({ query: ActivitySummaryQuery }),
    success: ActivitySummary,
    error: Schema.Union([
      ScreenObservationFailedError,
      ScreenObservationHistoryUnavailableError,
    ]),
  },
  getCaptureStatus: {
    payload: Schema.Void,
    success: ScreenObservationStatus,
    error: ScreenObservationFailedError,
  },
  retryScreenpipeStartup: {
    payload: Schema.Void,
    success: ScreenObservationStatus,
    error: mutationError,
  },
  setCapturePreference: {
    payload: Schema.Struct({ preference: CapturePreference }),
    success: ScreenObservationStatus,
    error: mutationError,
  },
} as const;
