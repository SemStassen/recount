import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { Schema } from "effect";

export const timeEntryFieldsSchema = Schema.Struct({
  startedAt: Schema.DateTimeUtcFromMillis,
  stoppedAt: Schema.DateTimeUtcFromMillis,
  projectId: CompletedTimeEntry.fields.projectId,
  activityId: CompletedTimeEntry.fields.activityId,
});

/** Decoded editor values, as sent to create and patched into update. */
export type TimeEntryFields = typeof timeEntryFieldsSchema.Type;

/** Editable form state; instants are epoch milliseconds. */
export type TimeEntryFormValues = typeof timeEntryFieldsSchema.Encoded;

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  startedAt: 0,
  stoppedAt: 0,
  projectId: null,
  activityId: null,
};
