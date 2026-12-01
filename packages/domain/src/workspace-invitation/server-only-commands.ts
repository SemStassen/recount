import {
  EmailAddress,
  generateUuid,
  WorkspaceCommand,
  WorkspaceInvitationId,
  workspaceMembersWith,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";
import { WorkspaceInvitation } from "./workspace-invitation.ts";

export const SendWorkspaceInvitationCommand = WorkspaceCommand(
  "workspace-invitation/SendWorkspaceInvitation",
  {
    workspaceInvitationId: WorkspaceInvitationId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => WorkspaceInvitationId.make(generateUuid()))
      )
    ),
    email: EmailAddress,
  },
  {
    lane: "server-only",
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [WorkspaceInvitationAlreadyMemberError],
    success: WorkspaceInvitation,
  }
);

export type SendWorkspaceInvitationCommand =
  typeof SendWorkspaceInvitationCommand.Type;

export const ResendWorkspaceInvitationCommand = WorkspaceCommand(
  "workspace-invitation/ResendWorkspaceInvitation",
  { workspaceInvitationId: WorkspaceInvitationId },
  {
    lane: "server-only",
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
    ],
    success: WorkspaceInvitation,
  }
);

export type ResendWorkspaceInvitationCommand =
  typeof ResendWorkspaceInvitationCommand.Type;

export const RevokeWorkspaceInvitationCommand = WorkspaceCommand(
  "workspace-invitation/RevokeWorkspaceInvitation",
  { workspaceInvitationId: WorkspaceInvitationId },
  {
    lane: "server-only",
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
    ],
    success: WorkspaceInvitation,
  }
);

export type RevokeWorkspaceInvitationCommand =
  typeof RevokeWorkspaceInvitationCommand.Type;
