import { UserId, WorkspaceMemberId, WorkspaceRole } from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceMemberUsername = Schema.Trim.check(
  Schema.isMinLength(1)
).pipe(Schema.brand("WorkspaceMemberUsername"));

export const WorkspaceMember = Schema.Struct({
  id: WorkspaceMemberId,
  userId: UserId,
  role: WorkspaceRole,
  username: WorkspaceMemberUsername,
});

export type WorkspaceMember = typeof WorkspaceMember.Type;

export const WorkspaceMemberPatch = Schema.Struct({
  username: Schema.optionalKey(WorkspaceMemberUsername),
});

export type WorkspaceMemberPatch = typeof WorkspaceMemberPatch.Type;

export function updateWorkspaceMember(
  member: WorkspaceMember,
  patch: WorkspaceMemberPatch
): WorkspaceMember {
  return WorkspaceMember.make({ ...member, ...patch });
}
