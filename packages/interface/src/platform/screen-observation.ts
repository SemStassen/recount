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

/** Mirrors the activity-summary response from the pinned Screenpipe revision. */
export const ActivitySummary = Schema.Struct({
  apps: Schema.Array(
    Schema.Struct({
      first_seen: Schema.String,
      frame_count: Schema.Number,
      last_seen: Schema.String,
      minutes: Schema.Number,
      name: Schema.String,
    })
  ),
  audio_summary: Schema.Struct({
    segment_count: Schema.Number,
    speakers: Schema.Array(
      Schema.Struct({ name: Schema.String, segment_count: Schema.Number })
    ),
    top_transcriptions: Schema.Array(
      Schema.Struct({
        device: Schema.String,
        speaker: Schema.String,
        timestamp: Schema.String,
        transcription: Schema.String,
      })
    ),
  }),
  data_status: Schema.String,
  edited_files: Schema.Array(
    Schema.Struct({ frame_count: Schema.Number, path: Schema.String })
  ),
  guidance: Schema.optionalKey(
    Schema.Struct({
      next_best_query: Schema.NullOr(Schema.String),
      searched_endpoints: Schema.Array(Schema.String),
    })
  ),
  key_texts: Schema.Array(
    Schema.Struct({
      app_name: Schema.String,
      text: Schema.String,
      timestamp: Schema.String,
      window_name: Schema.String,
    })
  ),
  memories: Schema.optionalKey(
    Schema.NullOr(
      Schema.Array(
        Schema.Struct({
          content: Schema.String,
          created_at: Schema.String,
          id: Schema.Number,
          importance: Schema.Number,
          source: Schema.String,
          tags: Schema.Array(Schema.String),
        })
      )
    )
  ),
  query_status: Schema.String,
  recording: Schema.optionalKey(
    Schema.Struct({
      audio_segments_in_range: Schema.Number,
      frames_in_range: Schema.Number,
      last_audio_at: Schema.NullOr(Schema.String),
      last_frame_at: Schema.NullOr(Schema.String),
      recent_capture: Schema.Boolean,
    })
  ),
  snippets: Schema.optionalKey(
    Schema.NullOr(
      Schema.Array(
        Schema.Struct({
          app_name: Schema.NullOr(Schema.String),
          source: Schema.String,
          speaker: Schema.NullOr(Schema.String),
          text: Schema.String,
          timestamp: Schema.String,
          window_name: Schema.NullOr(Schema.String),
        })
      )
    )
  ),
  time_range: Schema.Struct({ end: Schema.String, start: Schema.String }),
  total_active_minutes: Schema.Number,
  total_frames: Schema.Number,
  windows: Schema.Array(
    Schema.Struct({
      app_name: Schema.String,
      browser_url: Schema.String,
      frame_count: Schema.Number,
      minutes: Schema.Number,
      window_name: Schema.String,
    })
  ),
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
