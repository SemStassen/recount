import {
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
  { access: [], rejects: [] }
);

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

/** Only the server applies it, like an invitation: access changes never replay from a device. */
export const LeaveWorkspaceCommand = WorkspaceCommand(
  "workspace-member/LeaveWorkspace",
  {},
  { access: [], rejects: [LastWorkspaceOwnerError] }
);

export type LeaveWorkspaceCommand = typeof LeaveWorkspaceCommand.Type;

export const SuspendWorkspaceMemberCommand = WorkspaceCommand(
  "workspace-member/SuspendWorkspaceMember",
  { workspaceMemberId: WorkspaceMemberId },
  {
    access: ["manageWorkspaceMembers"],
    rejects: [WorkspaceMemberNotFoundError],
  }
);

export type SuspendWorkspaceMemberCommand =
  typeof SuspendWorkspaceMemberCommand.Type;

export const ChangeWorkspaceMemberRoleCommand = WorkspaceCommand(
  "workspace-member/ChangeWorkspaceMemberRole",
  { workspaceMemberId: WorkspaceMemberId, role: WorkspaceRole },
  {
    access: ["manageWorkspaceMembers"],
    rejects: [WorkspaceMemberNotFoundError, LastWorkspaceOwnerError],
  }
);

export type ChangeWorkspaceMemberRoleCommand =
  typeof ChangeWorkspaceMemberRoleCommand.Type;
