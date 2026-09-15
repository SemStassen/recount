import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

export const TimeEntryFields = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.NullOr(Schema.DateTimeUtc),
});

export type TimeEntryFields = typeof TimeEntryFields.Type;
