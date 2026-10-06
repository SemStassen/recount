import { RecordedActivitySummaryQuery } from "@recount/interface/platform";
import { DateTime, Duration, Schema } from "effect";

/** Fixed anchor keeps non-live tests deterministic; callers choose the duration. */
const makeRecordedActivityQuery = (
  start = DateTime.makeUnsafe("2026-06-09T12:00:00Z"),
  duration = Duration.hours(1)
): RecordedActivitySummaryQuery => ({
  start,
  end: DateTime.addDuration(start, duration),
});

export const recordedActivityQuery = makeRecordedActivityQuery();

export const encodedRecordedActivityQuery = Schema.encodeSync(
  RecordedActivitySummaryQuery
)(recordedActivityQuery);
