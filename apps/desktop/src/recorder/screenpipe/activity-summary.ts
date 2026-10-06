import { RecordedActivitySummary } from "@recount/interface/platform";
import { Schema } from "effect";

/** Wire response from the pinned Screenpipe revision; stays native-only. */
export const ScreenpipeActivitySummary = Schema.Struct({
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

/** Select explicitly so captured text, audio, and provider metadata never cross IPC. */
export const toRecordedActivitySummary = (
  summary: typeof ScreenpipeActivitySummary.Type
): RecordedActivitySummary =>
  RecordedActivitySummary.make({
    apps: summary.apps.map((app) => ({
      name: app.name,
      firstSeen: app.first_seen,
      lastSeen: app.last_seen,
      frameCount: app.frame_count,
      minutes: app.minutes,
    })),
    windows: summary.windows.map((window) => ({
      appName: window.app_name,
      windowName: window.window_name,
      browserUrl: window.browser_url,
      frameCount: window.frame_count,
      minutes: window.minutes,
    })),
    timeRange: summary.time_range,
    estimatedActiveMinutes: summary.total_active_minutes,
    frameCount: summary.total_frames,
  });
