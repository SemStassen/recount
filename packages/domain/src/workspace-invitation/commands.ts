import {
  EmailAddress,
  generateUuid,
  WorkspaceCommand,
  UserCommand,
  WorkspaceInvitationId,
  AuthorizationError,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { Workspace, WorkspaceNotFoundError } from "#workspace";

import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";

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
    access: ["manageWorkspaceMembers"],
    rejects: [WorkspaceInvitationAlreadyMemberError],
  }
);

export type SendWorkspaceInvitationCommand =
  typeof SendWorkspaceInvitationCommand.Type;

export const ResendWorkspaceInvitationCommand = WorkspaceCommand(
  "workspace-invitation/ResendWorkspaceInvitation",
  { workspaceInvitationId: WorkspaceInvitationId },
  {
    access: ["manageWorkspaceMembers"],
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
  { workspaceInvitationId: WorkspaceInvitationId },
  {
    access: ["manageWorkspaceMembers"],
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
  { workspaceInvitationId: WorkspaceInvitationId },
  {
    rejects: [
      AuthorizationError,
      WorkspaceNotFoundError,
      WorkspaceInvitationNotFoundError,
      WorkspaceInvitationNotPendingError,
      WorkspaceInvitationExpiredError,
    ],
    success: Schema.Struct({
      workspaceId: Workspace.fields.id,
      workspaceSlug: Workspace.fields.slug,
    }),
  }
);

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
