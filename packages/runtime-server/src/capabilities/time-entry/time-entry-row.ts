import { TimeEntry } from "@recount/domain/time-entry";
import { Schema, SchemaTransformation, Struct } from "effect";

/** A row stores the period as two timestamps. */
export const TimeEntryRow = Schema.Struct({
  ...Struct.omit(TimeEntry.fields, ["period"]),
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
}).pipe(
  Schema.decodeTo(
    Schema.toType(TimeEntry),
    SchemaTransformation.transform({
      decode: ({ startedAt, stoppedAt, ...row }) => ({
        ...row,
        period: { start: startedAt, end: stoppedAt },
      }),
      encode: ({ period, ...timeEntry }) => ({
        ...timeEntry,
        startedAt: period.start,
        stoppedAt: period.end,
      }),
    })
  )
);
