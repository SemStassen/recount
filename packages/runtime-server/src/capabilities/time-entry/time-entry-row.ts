import { TimeEntry } from "@recount/domain/time-entry";
import { Schema } from "effect";

// Only the column codecs change, so the interval check still holds for the row.
export const TimeEntryRow = TimeEntry.mapFields(
  (fields) => ({
    ...fields,
    startedAt: Schema.DateTimeUtcFromDate,
    stoppedAt: Schema.DateTimeUtcFromDate,
  }),
  { unsafePreserveChecks: true }
);
