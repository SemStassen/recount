import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import {
  anyMember,
  AuthorizationError,
  membersWith,
  TaggedCommand,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";

export const CreateWorkspaceMemberCommand = Schema.Struct({
  workspaceId: WorkspaceId,
  userId: UserId,
  fullName: Schema.String,
  role: WorkspaceRole,
});

export type CreateWorkspaceMemberCommand =
  typeof CreateWorkspaceMemberCommand.Type;

export const AdmitWorkspaceMemberCommand = Schema.Struct({
  ...CreateWorkspaceMemberCommand.fields,
  inactiveWorkspaceMemberId: Schema.NullOr(WorkspaceMemberId),
});

export type AdmitWorkspaceMemberCommand =
  typeof AdmitWorkspaceMemberCommand.Type;

/** Every Member may leave. Server-only, like an invitation: access changes never replay from a device. */
export const LeaveWorkspaceCommand = TaggedCommand(
  "workspace-member/LeaveWorkspace",
  {},
  { access: anyMember, rejects: [LastWorkspaceOwnerError] }
);

export type LeaveWorkspaceCommand = typeof LeaveWorkspaceCommand.Type;

export const RemoveWorkspaceMemberCommand = TaggedCommand(
  "workspace-member/RemoveWorkspaceMember",
  { workspaceMemberId: WorkspaceMemberId },
  {
    access: membersWith("manageMembers"),
    rejects: [AuthorizationError, WorkspaceMemberNotFoundError],
  }
);

export type RemoveWorkspaceMemberCommand =
  typeof RemoveWorkspaceMemberCommand.Type;

export const ChangeWorkspaceMemberRoleCommand = TaggedCommand(
  "workspace-member/ChangeWorkspaceMemberRole",
  { workspaceMemberId: WorkspaceMemberId, role: WorkspaceRole },
  {
    access: membersWith("manageMembers"),
    rejects: [
      AuthorizationError,
      WorkspaceMemberNotFoundError,
      LastWorkspaceOwnerError,
    ],
  }
);

export type ChangeWorkspaceMemberRoleCommand =
  typeof ChangeWorkspaceMemberRoleCommand.Type;
