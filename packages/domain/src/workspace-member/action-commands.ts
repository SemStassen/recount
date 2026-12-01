import {
  anyWorkspaceMember,
  AuthorizationError,
  workspaceMembersWith,
  WorkspaceCommand,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";

import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "./workspace-member-errors.ts";

/** Every Workspace Member may leave. Server-only, like an invitation: access changes never replay from a device. */
export const LeaveWorkspaceCommand = WorkspaceCommand(
  "workspace-member/LeaveWorkspace",
  {},
  {
    lane: "action",
    access: anyWorkspaceMember,
    rejects: [LastWorkspaceOwnerError],
    success: Schema.Void,
  }
);

export type LeaveWorkspaceCommand = typeof LeaveWorkspaceCommand.Type;

export const SuspendWorkspaceMemberCommand = WorkspaceCommand(
  "workspace-member/SuspendWorkspaceMember",
  { workspaceMemberId: WorkspaceMemberId },
  {
    lane: "action",
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [AuthorizationError, WorkspaceMemberNotFoundError],
    success: Schema.Void,
  }
);

export type SuspendWorkspaceMemberCommand =
  typeof SuspendWorkspaceMemberCommand.Type;

export const ChangeWorkspaceMemberRoleCommand = WorkspaceCommand(
  "workspace-member/ChangeWorkspaceMemberRole",
  { workspaceMemberId: WorkspaceMemberId, role: WorkspaceRole },
  {
    lane: "action",
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [
      AuthorizationError,
      WorkspaceMemberNotFoundError,
      LastWorkspaceOwnerError,
    ],
    success: Schema.Void,
  }
);

export type ChangeWorkspaceMemberRoleCommand =
  typeof ChangeWorkspaceMemberRoleCommand.Type;
