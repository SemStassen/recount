import type { Effect } from "effect";
import { Schema } from "effect";

/**
 * Readiness of local capture, not proof that new observations are arriving. A failure
 * names only what the user can act on: `permissionRequired` means the OS denied screen
 * recording, which the user grants in system settings before retrying; `unavailable`
 * covers every other cause.
 */
export const CaptureStatus = Schema.Union([
  Schema.TaggedStruct("Stopped", {}),
  Schema.TaggedStruct("Starting", {}),
  Schema.TaggedStruct("Ready", {}),
  Schema.TaggedStruct("Failed", {
    reason: Schema.Literals(["permissionRequired", "unavailable"]),
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type CaptureStatus = typeof CaptureStatus.Type;

export const RecordedActivityStatus = Schema.Struct({
  isCaptureEnabled: Schema.Boolean,
  capture: CaptureStatus,
  historyAvailability: Schema.Literals([
    "available",
    "recordingEngineUnavailable",
  ]),
});

export type RecordedActivityStatus = typeof RecordedActivityStatus.Type;

/** Retry restarts a failed capture or an unavailable recording engine. */
export function canRetryCapture(status: RecordedActivityStatus): boolean {
  return (
    CaptureStatus.guards.Failed(status.capture) ||
    status.historyAvailability !== "available"
  );
}

export const RecordedActivitySummaryQuery = Schema.Struct({
  start: Schema.DateTimeUtcFromString,
  end: Schema.DateTimeUtcFromString,
});

export type RecordedActivitySummaryQuery =
  typeof RecordedActivitySummaryQuery.Type;

/** Recorded screen activity needed for review, independent of the recording engine. */
export const RecordedActivitySummary = Schema.Struct({
  apps: Schema.Array(
    Schema.Struct({
      firstSeen: Schema.String,
      frameCount: Schema.Finite,
      lastSeen: Schema.String,
      minutes: Schema.Finite,
      name: Schema.String,
    })
  ),
  timeRange: Schema.Struct({ end: Schema.String, start: Schema.String }),
  estimatedActiveMinutes: Schema.Finite,
  frameCount: Schema.Finite,
  windows: Schema.Array(
    Schema.Struct({
      appName: Schema.String,
      browserUrl: Schema.String,
      frameCount: Schema.Finite,
      minutes: Schema.Finite,
      windowName: Schema.String,
    })
  ),
});

export type RecordedActivitySummary = typeof RecordedActivitySummary.Type;

export interface RecordedActivity {
  readonly getCaptureStatus: Effect.Effect<RecordedActivityStatus>;
  readonly setCaptureEnabled: (
    isEnabled: boolean
  ) => Effect.Effect<RecordedActivityStatus>;
  /** Retries eligible capture without changing the saved capture-enabled setting. */
  readonly retryCapture: Effect.Effect<RecordedActivityStatus>;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary>;
}
