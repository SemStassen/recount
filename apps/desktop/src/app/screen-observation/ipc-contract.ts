import {
  ActivitySummary,
  ActivitySummaryQuery,
  CapturePreference,
  ScreenObservationAuthorization,
  ScreenObservationAuthorizationRequiredError,
  ScreenObservationStatus,
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
  ScreenRecordingPermissionRequiredError,
} from "@recount/interface/platform";
import { Schema } from "effect";

import { ipcOperation } from "../ipc-operation.ts";

const mutationError = Schema.Union([
  ScreenObservationFailedError,
  ScreenRecordingPermissionRequiredError,
]);

export const screenObservationIpc = {
  getActivitySummary: ipcOperation(
    Schema.Tuple([Schema.optional(ActivitySummaryQuery)]),
    ActivitySummary,
    Schema.Union([
      ScreenObservationFailedError,
      ScreenObservationAuthorizationRequiredError,
      ScreenObservationHistoryUnavailableError,
    ])
  ),
  getStatus: ipcOperation(
    Schema.Tuple([]),
    ScreenObservationStatus,
    ScreenObservationFailedError
  ),
  retryCapture: ipcOperation(
    Schema.Tuple([]),
    ScreenObservationStatus,
    mutationError
  ),
  setCapturePreference: ipcOperation(
    Schema.Tuple([CapturePreference]),
    ScreenObservationStatus,
    mutationError
  ),
  syncSession: ipcOperation(
    Schema.Tuple([ScreenObservationAuthorization]),
    ScreenObservationStatus,
    ScreenObservationFailedError
  ),
};
