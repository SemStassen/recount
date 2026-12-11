import { TimeEntry } from "@recount/domain/time-entry";
import * as TimeRange from "@recount/kernel/time-range";
import { DateTime, Schema } from "effect";

export const TimeEntryForm = Schema.Struct({
  interval: TimeRange.Schema,
  projectId: Schema.toType(TimeEntry.fields.projectId),
  activityId: TimeEntry.fields.activityId,
  notes: TimeEntry.fields.notes,
});

export type TimeEntryForm = typeof TimeEntryForm.Type;

/** Editable form state. */
export type TimeEntryFormValues = typeof TimeEntryForm.Encoded;

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  interval: { start: DateTime.makeUnsafe(0), end: DateTime.makeUnsafe(0) },
  projectId: null,
  activityId: null,
  notes: "",
};
