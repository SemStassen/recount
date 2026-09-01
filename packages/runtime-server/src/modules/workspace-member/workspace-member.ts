import { UserId, WorkspaceMemberId, WorkspaceRole } from "@recount/kernel";
import * as S from "effect/Schema";

export const WorkspaceMemberUsername = S.Trimmed.check(S.isMinLength(1)).pipe(
  S.brand("WorkspaceMemberUsername")
);

export type WorkspaceMember = typeof WorkspaceMember.Type;
export const WorkspaceMember = S.Struct({
  id: WorkspaceMemberId,
  userId: UserId,
  role: WorkspaceRole,
  username: WorkspaceMemberUsername,
});
