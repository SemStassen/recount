import {
  anyWorkspaceMember,
  AuthorizationError,
  workspaceMembersWith,
  WorkspaceCommand,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";

import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "./workspace-member-errors.ts";
import { WorkspaceMemberPatch } from "./workspace-member.ts";

export const UpdateSelfWorkspaceMemberCommand = WorkspaceCommand(
  "workspace-member/UpdateSelfWorkspaceMember",
  {
    patch: WorkspaceMemberPatch,
  },
  { access: anyWorkspaceMember, rejects: [] }
);

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

/** Every Workspace Member may leave. Server-only, like an invitation: access changes never replay from a device. */
export const LeaveWorkspaceCommand = WorkspaceCommand(
  "workspace-member/LeaveWorkspace",
  {},
  { access: anyWorkspaceMember, rejects: [LastWorkspaceOwnerError] }
);

export type LeaveWorkspaceCommand = typeof LeaveWorkspaceCommand.Type;

export const SuspendWorkspaceMemberCommand = WorkspaceCommand(
  "workspace-member/SuspendWorkspaceMember",
  { workspaceMemberId: WorkspaceMemberId },
  {
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [AuthorizationError, WorkspaceMemberNotFoundError],
  }
);

export type SuspendWorkspaceMemberCommand =
  typeof SuspendWorkspaceMemberCommand.Type;

export const ChangeWorkspaceMemberRoleCommand = WorkspaceCommand(
  "workspace-member/ChangeWorkspaceMemberRole",
  { workspaceMemberId: WorkspaceMemberId, role: WorkspaceRole },
  {
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [
      AuthorizationError,
      WorkspaceMemberNotFoundError,
      LastWorkspaceOwnerError,
    ],
  }
);

export type ChangeWorkspaceMemberRoleCommand =
  typeof ChangeWorkspaceMemberRoleCommand.Type;

export const workspaceMemberSyncCommands = [
  UpdateSelfWorkspaceMemberCommand,
] as const;
