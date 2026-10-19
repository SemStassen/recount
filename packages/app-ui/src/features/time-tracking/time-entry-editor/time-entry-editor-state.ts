import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryId } from "@recount/kernel";
import { DateTime, Schema } from "effect";

export const timeEntryFieldsSchema = Schema.Struct({
  startedAt: Schema.DateTimeUtcFromMillis,
  stoppedAt: Schema.DateTimeUtcFromMillis,
  projectId: CompletedTimeEntry.fields.projectId,
  activityId: CompletedTimeEntry.fields.activityId,
}).check(
  Schema.makeFilter((fields) =>
    DateTime.isGreaterThanOrEqualTo(fields.stoppedAt, fields.startedAt)
      ? true
      : { path: ["stoppedAt"], issue: "Stop must not be before start" }
  )
);

export type TimeEntryFormValues = typeof timeEntryFieldsSchema.Encoded;

export const TimeEntryDraft = Schema.Struct({
  id: TimeEntryId,
  entry: Schema.NullOr(CompletedTimeEntry),
  zone: Schema.TimeZone,
  // Encoded values belong to the editor, including values failing validation.
  values: Schema.Struct({
    startedAt: Schema.Finite,
    stoppedAt: Schema.Finite,
    projectId: Schema.NullOr(Schema.String),
    activityId: Schema.NullOr(Schema.String),
  }),
});

export type TimeEntryDraft = typeof TimeEntryDraft.Type;

export interface TimeEntryPreview {
  readonly id: TimeEntryId;
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
  readonly projectId: string | null;
}

export const TimeEntryWrite = Schema.Struct({
  kind: Schema.Literals(["save", "delete"]),
  requestId: Schema.String,
  draft: TimeEntryDraft,
});

export type TimeEntryWrite = typeof TimeEntryWrite.Type;

export function timeEntryPreview(
  draft: TimeEntryDraft | null
): TimeEntryPreview | null {
  if (
    !draft ||
    !Number.isFinite(draft.values.startedAt) ||
    !Number.isFinite(draft.values.stoppedAt) ||
    draft.values.stoppedAt < draft.values.startedAt
  ) {
    return null;
  }

  return {
    id: draft.id,
    startedAt: DateTime.makeUnsafe(draft.values.startedAt),
    stoppedAt: DateTime.makeUnsafe(draft.values.stoppedAt),
    projectId: draft.values.projectId,
  };
}
