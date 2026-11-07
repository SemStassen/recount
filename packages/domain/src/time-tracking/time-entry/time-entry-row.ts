import { Schema, SchemaTransformation, Struct } from "effect";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import { TimeEntryFields } from "./shared.ts";
import { Timer } from "./timer.ts";

const TimeEntryColumns = Schema.Struct({
  ...TimeEntryFields.fields,
  startedAt: Schema.DateTimeUtcFromDate,
});

/** A stored Timer: a row without `stoppedAt`. */
export const TimerRow = Schema.Struct({
  ...TimeEntryColumns.fields,
  stoppedAt: Schema.Null,
}).pipe(
  Schema.decodeTo(
    Schema.toType(Timer),
    SchemaTransformation.transform({
      decode: (row) => ({
        _tag: "Timer" as const,
        ...Struct.omit(row, ["stoppedAt"]),
      }),
      encode: (timer) => ({ ...Struct.omit(timer, ["_tag"]), stoppedAt: null }),
    })
  )
);

const CompletedTimeEntryColumns = Schema.Struct({
  ...TimeEntryColumns.fields,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

/** What an update may change: never the id or the owner. */
export const CompletedTimeEntryValues = Schema.Struct(
  Struct.pick(CompletedTimeEntryColumns.fields, [
    "projectId",
    "activityId",
    "startedAt",
    "stoppedAt",
    "notes",
  ])
);

/** A stored completed Time Entry: a row with `stoppedAt`. */
export const CompletedTimeEntryRow = CompletedTimeEntryColumns.pipe(
  Schema.decodeTo(
    Schema.toType(CompletedTimeEntry),
    SchemaTransformation.transform({
      decode: (row) => ({ _tag: "CompletedTimeEntry" as const, ...row }),
      encode: (timeEntry) => Struct.omit(timeEntry, ["_tag"]),
    })
  )
);

export const TimeEntryRow = Schema.Union([TimerRow, CompletedTimeEntryRow]);
