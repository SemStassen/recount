import { Schema } from "effect";

/** Complete wire query accepted by Screenpipe's activity-summary endpoint. */
export const ScreenpipeActivitySummaryQuery = Schema.Struct({
  start_time: Schema.optionalKey(Schema.String),
  end_time: Schema.optionalKey(Schema.String),
  app_name: Schema.optionalKey(Schema.NullOr(Schema.String)),
  q: Schema.optionalKey(Schema.NullOr(Schema.String)),
  include_recording: Schema.optionalKey(Schema.Boolean),
  include_memories: Schema.optionalKey(Schema.Boolean),
  include_snippets: Schema.optionalKey(Schema.Boolean),
  include_guidance: Schema.optionalKey(Schema.Boolean),
  max_snippets: Schema.optionalKey(Schema.Number),
  max_snippet_chars: Schema.optionalKey(Schema.Number),
  max_memories: Schema.optionalKey(Schema.Number),
});

export type ScreenpipeActivitySummaryQuery =
  typeof ScreenpipeActivitySummaryQuery.Type;

/** Complete wire response returned by Screenpipe's activity-summary endpoint. */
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

export type ScreenpipeActivitySummary = typeof ScreenpipeActivitySummary.Type;
