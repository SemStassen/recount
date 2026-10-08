import {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  RecordedActivityStatus,
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
  ScreenRecordingPermissionRequiredError,
  WorkEvidence,
} from "@recount/interface/platform";
import { Schema } from "effect";

/** Native-only chronological observation access, not a renderer capability. */
export const RecordedActivityEvidenceQuery = Schema.Struct({
  start: Schema.Finite,
  end: Schema.Finite,
});

export type RecordedActivityEvidenceQuery =
  typeof RecordedActivityEvidenceQuery.Type;

export const RecordedActivityEvidence = Schema.Struct({
  start: Schema.Finite,
  end: Schema.Finite,
  observations: Schema.Array(WorkEvidence),
});

export type RecordedActivityEvidence = typeof RecordedActivityEvidence.Type;

export class RecordedActivityEvidenceError extends Schema.TaggedError<RecordedActivityEvidenceError>()(
  "desktop/RecordedActivityEvidenceError",
  {
    reason: Schema.Literals([
      "evidenceChanged",
      "limitExceeded",
      "invalidResult",
    ]),
  }
) {}

/** Native recorder history operation, deliberately not exposed to renderer IPC. */
export const recordedActivityEvidenceContract = {
  payload: Schema.Struct({ query: RecordedActivityEvidenceQuery }),
  success: RecordedActivityEvidence,
  error: Schema.Union([
    RecordedActivityEvidenceError,
    RecordedActivityFailedError,
    RecordedActivityHistoryUnavailableError,
  ]),
};

const mutationError = Schema.Union([
  RecordedActivityFailedError,
  ScreenRecordingPermissionRequiredError,
]);

/** Shared operation schemas for renderer IPC and recorder RPC. */
export const recordedActivityContracts = {
  getRecordedActivitySummary: {
    payload: Schema.Struct({ query: RecordedActivitySummaryQuery }),
    success: RecordedActivitySummary,
    error: Schema.Union([
      RecordedActivityFailedError,
      RecordedActivityHistoryUnavailableError,
    ]),
  },
  getCaptureStatus: {
    payload: Schema.Void,
    success: RecordedActivityStatus,
    error: RecordedActivityFailedError,
  },
  retryCapture: {
    payload: Schema.Void,
    success: RecordedActivityStatus,
    error: mutationError,
  },
  setCaptureEnabled: {
    payload: Schema.Struct({ enabled: Schema.Boolean }),
    success: RecordedActivityStatus,
    error: mutationError,
  },
} as const;
