import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import * as S from "effect/Schema";

export const TimeEntryFields = S.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
  stoppedAt: S.NullOr(S.DateTimeUtc),
});
export type TimeEntryFields = typeof TimeEntryFields.Type;
