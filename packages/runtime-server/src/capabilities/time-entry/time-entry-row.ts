import { TimeEntry, TimeEntryInterval } from "@recount/domain/time-entry";
import { Schema, SchemaTransformation, Struct } from "effect";

const TimeEntryIntervalColumns = Schema.Struct({
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

/** For a projection, which selects the two columns as one `interval` object. */
export const TimeEntryIntervalRow = TimeEntryIntervalColumns.pipe(
  Schema.decodeTo(TimeEntryInterval)
);

export const TimeEntryRow = Schema.Struct({
  ...Struct.omit(TimeEntry.fields, ["interval"]),
  ...TimeEntryIntervalColumns.fields,
}).pipe(
  Schema.decodeTo(
    Schema.toType(TimeEntry),
    SchemaTransformation.transform({
      decode: ({ startedAt, stoppedAt, ...row }) => ({
        ...row,
        interval: { startedAt, stoppedAt },
      }),
      encode: ({ interval, ...timeEntry }) => ({ ...timeEntry, ...interval }),
    })
  )
);
