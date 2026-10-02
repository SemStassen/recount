import { ActivitySummaryQuery } from "@recount/interface/platform";
import { DateTime, Duration, Schema } from "effect";

/** Fixed anchor keeps non-live tests deterministic; callers choose the duration. */
export const makeActivityQuery = (
  start = DateTime.makeUnsafe("2026-06-09T12:00:00Z"),
  duration = Duration.hours(1)
): ActivitySummaryQuery => ({
  start,
  end: DateTime.addDuration(start, duration),
});

export const activityQuery = makeActivityQuery();

export const encodedActivityQuery =
  Schema.encodeSync(ActivitySummaryQuery)(activityQuery);
