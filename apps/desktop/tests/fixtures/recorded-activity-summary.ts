import type { RecordedActivitySummary } from "@recount/interface/platform";

import { encodedRecordedActivityQuery } from "./recorded-activity-query.ts";

export const emptyRecordedActivitySummary = {
  apps: [],
  timeRange: encodedRecordedActivityQuery,
  estimatedActiveMinutes: 0,
  frameCount: 0,
  windows: [],
} satisfies RecordedActivitySummary;
