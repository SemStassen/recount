import { TimeEntry } from "@recount/domain/time-entry";
import { Schema } from "effect";

export const TimeEntryForm = Schema.Struct({
  interval: Schema.Struct({
    startedAt: Schema.DateTimeUtcFromMillis,
    stoppedAt: Schema.DateTimeUtcFromMillis,
  }).pipe(Schema.decodeTo(TimeEntry.fields.interval)),
  projectId: TimeEntry.fields.projectId,
  activityId: TimeEntry.fields.activityId,
  notes: TimeEntry.fields.notes,
});

export type TimeEntryForm = typeof TimeEntryForm.Type;

/** Editable form state; instants are epoch milliseconds. */
export type TimeEntryFormValues = typeof TimeEntryForm.Encoded;

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  interval: { startedAt: 0, stoppedAt: 0 },
  projectId: null,
  activityId: null,
  notes: "",
};
