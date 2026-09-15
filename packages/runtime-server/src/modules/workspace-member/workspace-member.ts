import { UserId, WorkspaceMemberId, WorkspaceRole } from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceMemberUsername = Schema.Trimmed.check(
  Schema.isMinLength(1)
).pipe(Schema.brand("WorkspaceMemberUsername"));

export const WorkspaceMember = Schema.Struct({
  id: WorkspaceMemberId,
  userId: UserId,
  role: WorkspaceRole,
  username: WorkspaceMemberUsername,
});

export type WorkspaceMember = typeof WorkspaceMember.Type;
