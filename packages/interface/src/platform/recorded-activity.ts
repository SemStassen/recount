import type { Effect } from "effect";
import { Schema } from "effect";

export class RecordedActivityFailedError extends Schema.TaggedError<RecordedActivityFailedError>()(
  "platform/RecordedActivityFailedError",
  {}
) {}

export class ScreenRecordingPermissionRequiredError extends Schema.TaggedError<ScreenRecordingPermissionRequiredError>()(
  "platform/ScreenRecordingPermissionRequiredError",
  {}
) {}

export class RecordedActivityHistoryUnavailableError extends Schema.TaggedError<RecordedActivityHistoryUnavailableError>()(
  "platform/RecordedActivityHistoryUnavailableError",
  {
    reason: Schema.Literals(["disabled", "captureUnavailable"]),
  }
) {}

export const RecordedActivityStatus = Schema.Struct({
  captureEnabled: Schema.Boolean,
  /** Readiness of local capture, not proof that new observations are arriving. */
  captureState: Schema.Literals(["stopped", "starting", "ready", "failed"]),
  historyAvailability: Schema.Literals([
    "available",
    "unavailableWhileDisabled",
    "captureUnavailable",
  ]),
});

export type RecordedActivityStatus = typeof RecordedActivityStatus.Type;

export const RecordedActivitySummaryQuery = Schema.Struct({
  start: Schema.DateTimeUtcFromString,
  end: Schema.DateTimeUtcFromString,
});

export type RecordedActivitySummaryQuery =
  typeof RecordedActivitySummaryQuery.Type;

/** Recorded screen activity needed for review, independent of the collector. */
export const RecordedActivitySummary = Schema.Struct({
  apps: Schema.Array(
    Schema.Struct({
      firstSeen: Schema.String,
      frameCount: Schema.Number,
      lastSeen: Schema.String,
      minutes: Schema.Number,
      name: Schema.String,
    })
  ),
  timeRange: Schema.Struct({ end: Schema.String, start: Schema.String }),
  estimatedActiveMinutes: Schema.Number,
  frameCount: Schema.Number,
  windows: Schema.Array(
    Schema.Struct({
      appName: Schema.String,
      browserUrl: Schema.String,
      frameCount: Schema.Number,
      minutes: Schema.Number,
      windowName: Schema.String,
    })
  ),
});

export type RecordedActivitySummary = typeof RecordedActivitySummary.Type;

export interface RecordedActivity {
  readonly getCaptureStatus: () => Effect.Effect<
    RecordedActivityStatus,
    RecordedActivityFailedError
  >;
  readonly setCaptureEnabled: (
    isEnabled: boolean
  ) => Effect.Effect<
    RecordedActivityStatus,
    RecordedActivityFailedError | ScreenRecordingPermissionRequiredError
  >;
  /** Retries eligible capture without changing the saved capture-enabled setting. */
  readonly retryCapture: () => Effect.Effect<
    RecordedActivityStatus,
    RecordedActivityFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<
    RecordedActivitySummary,
    RecordedActivityFailedError | RecordedActivityHistoryUnavailableError
  >;
}
