import {
  anyWorkspaceMember,
  AuthorizationError,
  WorkspaceCommand,
  WorkspaceMemberId,
  workspaceMembersWith,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";

import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "./workspace-member-errors.ts";

/** Every Workspace Member may leave. Only the server can apply changes to Workspace access. */
export const LeaveWorkspaceCommand = WorkspaceCommand(
  "workspace-member/LeaveWorkspace",
  {},
  {
    lane: "server-only",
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
    lane: "server-only",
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
    lane: "server-only",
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
