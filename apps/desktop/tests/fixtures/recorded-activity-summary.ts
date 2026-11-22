import type { RecordedActivitySummary } from "@recount/app-ui/host";

import { encodedRecordedActivityRange } from "./recorded-activity-query.ts";

export const emptyRecordedActivitySummary = {
  apps: [],
  timeRange: encodedRecordedActivityRange,
  estimatedActiveMinutes: 0,
  frameCount: 0,
  windows: [],
} satisfies RecordedActivitySummary;
