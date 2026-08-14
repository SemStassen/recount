import {
  generateUUID,
  NonEmptyTrimmedString,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
  WorkspaceScope,
} from "@recount/kernel";
import * as S from "effect/Schema";

export type WorkspaceMemberScope = typeof WorkspaceMemberScope.Type;
export const WorkspaceMemberScope = WorkspaceScope;

export type WorkspaceMember = typeof WorkspaceMember.Type;
export const WorkspaceMember = S.Struct({
  id: WorkspaceMemberId,
  workspaceId: WorkspaceId,
  userId: UserId,
  role: WorkspaceRole,
  displayName: NonEmptyTrimmedString,
});

export type WorkspaceMemberCreate = typeof WorkspaceMemberCreate.Type;
export const WorkspaceMemberCreate = S.Struct({
  userId: WorkspaceMember.fields.userId,
  workspaceRole: WorkspaceMember.fields.role,
  displayName: WorkspaceMember.fields.displayName,
});

export function createWorkspaceMember(
  scope: WorkspaceScope,
  data: WorkspaceMemberCreate
): WorkspaceMember {
  return WorkspaceMember.make({
    id: WorkspaceMemberId.make(generateUUID()),
    workspaceId: scope.workspaceId,
    userId: data.userId,
    role: data.workspaceRole,
    displayName: data.displayName,
  });
}
