import {
  workspaceMembersWith,
  TaggedCommand,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Schema } from "effect";

import {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";

export const ResendWorkspaceInvitationCommand = TaggedCommand(
  "workspace-invitation/ResendWorkspaceInvitation",
  { id: WorkspaceInvitationId },
  {
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
    ],
  }
);

export type ResendWorkspaceInvitationCommand =
  typeof ResendWorkspaceInvitationCommand.Type;

export const RevokeWorkspaceInvitationCommand = TaggedCommand(
  "workspace-invitation/RevokeWorkspaceInvitation",
  { id: WorkspaceInvitationId },
  {
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
    ],
  }
);

export type RevokeWorkspaceInvitationCommand =
  typeof RevokeWorkspaceInvitationCommand.Type;

export const AcceptWorkspaceInvitationCommand = Schema.Struct({
  id: WorkspaceInvitationId,
});

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
