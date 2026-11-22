import { TimeEntry } from "@recount/domain/time-entry";
import { TimeRange } from "@recount/kernel";
import { Schema } from "effect";

export const TimeEntryForm = Schema.Struct({
  interval: Schema.Struct({
    start: Schema.DateTimeUtcFromMillis,
    end: Schema.DateTimeUtcFromMillis,
  }).pipe(Schema.decodeTo(TimeRange)),
  projectId: TimeEntry.fields.projectId,
  activityId: TimeEntry.fields.activityId,
  notes: TimeEntry.fields.notes,
});

export type TimeEntryForm = typeof TimeEntryForm.Type;

/** Editable form state; instants are epoch milliseconds. */
export type TimeEntryFormValues = typeof TimeEntryForm.Encoded;

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  interval: { start: 0, end: 0 },
  projectId: null,
  activityId: null,
  notes: "",
};
