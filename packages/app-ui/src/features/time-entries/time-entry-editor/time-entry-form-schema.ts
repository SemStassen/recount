import { TimeEntry } from "@recount/domain/time-entry";
import { PeriodFromMillis } from "@recount/kernel";
import { Schema } from "effect";

export const TimeEntryFields = Schema.Struct({
  period: PeriodFromMillis,
  projectId: TimeEntry.fields.projectId,
  activityId: TimeEntry.fields.activityId,
  notes: TimeEntry.fields.notes,
});

export type TimeEntryFields = typeof TimeEntryFields.Type;

/** Editable form state; instants are epoch milliseconds. */
export type TimeEntryFormValues = typeof TimeEntryFields.Encoded;

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  period: { start: 0, end: 0 },
  projectId: null,
  activityId: null,
  notes: "",
};
