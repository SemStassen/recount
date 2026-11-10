import { RecordedActivitySummary } from "@recount/app-ui/host";
import { Schema } from "effect";

/**
 * The fields that Recount reads from `/activity-summary`. It stays native-only.
 * Decoding drops undeclared fields (audio, captured text, memories, guidance),
 * so they never enter the recorder and cannot break it.
 */
export const ScreenpipeActivitySummary = Schema.Struct({
  apps: Schema.Array(
    Schema.Struct({
      first_seen: Schema.String,
      frame_count: Schema.Finite,
      last_seen: Schema.String,
      minutes: Schema.Finite,
      name: Schema.String,
    })
  ),
  time_range: Schema.Struct({ end: Schema.String, start: Schema.String }),
  total_active_minutes: Schema.Finite,
  total_frames: Schema.Finite,
  windows: Schema.Array(
    Schema.Struct({
      app_name: Schema.String,
      browser_url: Schema.String,
      frame_count: Schema.Finite,
      minutes: Schema.Finite,
      window_name: Schema.String,
    })
  ),
});

export type ScreenpipeActivitySummary = typeof ScreenpipeActivitySummary.Type;

/** Select explicitly so captured text, audio, and provider metadata never cross IPC. */
export const toRecordedActivitySummary = (
  summary: ScreenpipeActivitySummary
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
