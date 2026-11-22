import type { RecordedActivitySummaryQuery } from "@recount/app-ui/host";
import { DateTime, Duration } from "effect";

/** A fixed anchor keeps non-live tests deterministic. Callers choose the duration. */
const makeRecordedActivityQuery = (
  start = DateTime.makeUnsafe("2026-06-09T12:00:00Z"),
  duration = Duration.hours(1)
): RecordedActivitySummaryQuery => ({
  start,
  end: DateTime.addDuration(start, duration),
});

export const recordedActivityQuery = makeRecordedActivityQuery();

/** The query as it crosses IPC and reaches Screenpipe. */
export const encodedRecordedActivityQuery = {
  start: DateTime.formatIso(recordedActivityQuery.start),
  end: DateTime.formatIso(recordedActivityQuery.end),
};
