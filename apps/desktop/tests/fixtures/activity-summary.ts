import type { ActivitySummary } from "@recount/interface/platform";

import { encodedActivityQuery } from "./activity-query.ts";

export const emptyActivitySummary = {
  apps: [],
  audio_summary: { segment_count: 0, speakers: [], top_transcriptions: [] },
  data_status: "complete",
  edited_files: [],
  key_texts: [],
  query_status: "complete",
  time_range: encodedActivityQuery,
  total_active_minutes: 0,
  total_frames: 0,
  windows: [],
} satisfies ActivitySummary;
