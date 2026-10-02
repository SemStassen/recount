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
    reason: Schema.Literals(["paused", "screenpipeFailed"]),
  }
) {}

export const CapturePreference = Schema.Literals(["enabled", "paused"]);

export type CapturePreference = typeof CapturePreference.Type;

export const ScreenObservationStatus = Schema.Struct({
  capturePreference: CapturePreference,
  screenpipeState: Schema.Literals([
    "stopped",
    "starting",
    "running",
    "failed",
  ]),
  historyAvailability: Schema.Literals([
    "available",
    "unavailableWhilePaused",
    "screenpipeFailed",
  ]),
});

export type ScreenObservationStatus = typeof ScreenObservationStatus.Type;

export const ActivitySummaryQuery = Schema.Struct({
  start: Schema.DateTimeUtcFromString,
  end: Schema.DateTimeUtcFromString,
});

export type ActivitySummaryQuery = typeof ActivitySummaryQuery.Type;

export const ActivitySummary = Schema.Struct({
  apps: Schema.Array(Schema.Struct({ name: Schema.String })),
});

export type ActivitySummary = typeof ActivitySummary.Type;

export interface ScreenObservation {
  readonly getCaptureStatus: () => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError
  >;
  readonly setCapturePreference: (
    preference: CapturePreference
  ) => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly retryScreenpipeStartup: () => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly getActivitySummary: (
    query: ActivitySummaryQuery
  ) => Effect.Effect<
    ActivitySummary,
    ScreenObservationFailedError | ScreenObservationHistoryUnavailableError
  >;
}
