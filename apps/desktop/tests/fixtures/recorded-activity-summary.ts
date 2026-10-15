import type { RecordedActivitySummary } from "@recount/app-ui/host";

import { encodedRecordedActivityQuery } from "./recorded-activity-query.ts";

export const emptyRecordedActivitySummary = {
  apps: [],
  timeRange: encodedRecordedActivityQuery,
  estimatedActiveMinutes: 0,
  frameCount: 0,
  windows: [],
} satisfies RecordedActivitySummary;
