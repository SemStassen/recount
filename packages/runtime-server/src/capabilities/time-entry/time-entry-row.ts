import { TimeEntry } from "@recount/domain/time-entry";
import { TimeRange } from "@recount/kernel";
import { Schema, SchemaTransformation, Struct } from "effect";

/** For a projection, which selects the two columns as one `interval: { start, end }` object. */
export const TimeEntryIntervalRow = Schema.Struct({
  start: Schema.DateTimeUtcFromDate,
  end: Schema.DateTimeUtcFromDate,
}).pipe(Schema.decodeTo(TimeRange));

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
