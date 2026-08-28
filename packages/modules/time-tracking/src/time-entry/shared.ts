import {
  generateUUID,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Effect } from "effect";
import * as S from "effect/Schema";

export const GeneratedTimeEntryId = TimeEntryId.pipe(
  S.withConstructorDefault(Effect.sync(() => TimeEntryId.make(generateUUID())))
);

export const TimeEntryFields = S.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
  stoppedAt: S.NullOr(S.DateTimeUtc),
});
export type TimeEntryFields = typeof TimeEntryFields.Type;
