import type * as TimeRange from "@recount/kernel/time-range";
import { DateTime } from "effect";

export const recordedActivityRange: TimeRange.TimeRange = {
  start: DateTime.makeUnsafe("2026-06-09T12:00:00Z"),
  end: DateTime.makeUnsafe("2026-06-09T13:00:00Z"),
};

/** The range as it crosses IPC and reaches Screenpipe. */
export const encodedRecordedActivityRange = {
  start: DateTime.formatIso(recordedActivityRange.start),
  end: DateTime.formatIso(recordedActivityRange.end),
};
