import { TimeEntry } from "@recount/domain/time-entry";
import { Schema } from "effect";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntry.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
}).pipe(Schema.decodeTo(Schema.toType(TimeEntry)));
