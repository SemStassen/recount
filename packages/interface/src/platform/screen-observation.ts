import type { Effect } from "effect";
import { Schema } from "effect";

export class ScreenObservationFailedError extends Schema.TaggedError<ScreenObservationFailedError>()(
  "platform/ScreenObservationFailedError",
  {}
) {}

export class ScreenRecordingPermissionRequiredError extends Schema.TaggedError<ScreenRecordingPermissionRequiredError>()(
  "platform/ScreenRecordingPermissionRequiredError",
  {}
) {}

export class ScreenObservationHistoryUnavailableError extends Schema.TaggedError<ScreenObservationHistoryUnavailableError>()(
  "platform/ScreenObservationHistoryUnavailableError",
  {
    reason: Schema.Literals(["paused", "collectorFailed"]),
  }
) {}

export const CapturePreference = Schema.Literals(["enabled", "paused"]);

export type CapturePreference = typeof CapturePreference.Type;

export const ScreenObservationStatus = Schema.Struct({
  capturePreference: CapturePreference,
  collector: Schema.Literals(["stopped", "starting", "running", "failed"]),
  historyAvailability: Schema.Literals([
    "available",
    "unavailableWhilePaused",
    "collectorFailed",
  ]),
});

export type ScreenObservationStatus = typeof ScreenObservationStatus.Type;

export const ActivitySummaryQuery = Schema.Struct({
  start: Schema.optionalKey(Schema.String),
  end: Schema.optionalKey(Schema.String),
});

export type ActivitySummaryQuery = typeof ActivitySummaryQuery.Type;

export const ActivitySummary = Schema.Struct({
  apps: Schema.Array(Schema.Struct({ name: Schema.String })),
});

export type ActivitySummary = typeof ActivitySummary.Type;

export interface ScreenObservation {
  readonly getStatus: () => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError
  >;
  readonly setCapturePreference: (
    preference: CapturePreference
  ) => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly retryCapture: () => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly getActivitySummary: (
    query?: ActivitySummaryQuery
  ) => Effect.Effect<
    ActivitySummary,
    ScreenObservationFailedError | ScreenObservationHistoryUnavailableError
  >;
}
