import {
  EmailAddress,
  generateUuid,
  workspaceMembersWith,
  WorkspaceCommand,
  UserCommand,
  WorkspaceInvitationId,
  AuthorizationError,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { WorkspaceNotFoundError } from "#workspace";

import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";

export const SendWorkspaceInvitationCommand = WorkspaceCommand(
  "workspace-invitation/SendWorkspaceInvitation",
  {
    id: WorkspaceInvitationId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => WorkspaceInvitationId.make(generateUuid()))
      )
    ),
    email: EmailAddress,
  },
  {
    access: workspaceMembersWith("manageWorkspaceMembers"),
    rejects: [WorkspaceInvitationAlreadyMemberError],
  }
);

export type SendWorkspaceInvitationCommand =
  typeof SendWorkspaceInvitationCommand.Type;

export const ResendWorkspaceInvitationCommand = WorkspaceCommand(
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

export const RevokeWorkspaceInvitationCommand = WorkspaceCommand(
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

export const AcceptWorkspaceInvitationCommand = UserCommand(
  "workspace-invitation/AcceptWorkspaceInvitation",
  { id: WorkspaceInvitationId },
  {
    rejects: [
      AuthorizationError,
      WorkspaceNotFoundError,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      WorkspaceInvitationExpiredError,
    ],
  }
);

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
