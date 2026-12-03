import { TimeEntry } from "@recount/domain/time-entry";
import { Schema, SchemaTransformation, Struct } from "effect";

export const TimeEntryRow = Schema.Struct({
  ...Struct.omit(TimeEntry.fields, ["interval"]),
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
}).pipe(
  Schema.decodeTo(
    Schema.toType(TimeEntry),
    SchemaTransformation.transform({
      decode: ({ startedAt, stoppedAt, ...row }) => ({
        ...row,
        interval: { start: startedAt, end: stoppedAt },
      }),
      encode: ({ interval, ...timeEntry }) => ({
        ...timeEntry,
        startedAt: interval.start,
        stoppedAt: interval.end,
      }),
    })
  )
);
