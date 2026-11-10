import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { Schema } from "effect";

export const TimeEntryFields = Schema.Struct({
  startedAt: Schema.DateTimeUtcFromMillis,
  stoppedAt: Schema.DateTimeUtcFromMillis,
  projectId: CompletedTimeEntry.fields.projectId,
  activityId: CompletedTimeEntry.fields.activityId,
  notes: CompletedTimeEntry.fields.notes,
});

/** Decoded editor values, as sent to create and patched into update. */
export type TimeEntryFields = typeof TimeEntryFields.Type;

/** Editable form state; instants are epoch milliseconds. */
export type TimeEntryFormValues = typeof TimeEntryFields.Encoded;

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  startedAt: 0,
  stoppedAt: 0,
  projectId: null,
  activityId: null,
  notes: "",
};
