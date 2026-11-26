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

import { Workspace, WorkspaceNotFoundError } from "#workspace";

import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationExpiredError,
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
    lane: "action",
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
    lane: "action",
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
    lane: "action",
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

const JoinedWorkspace = Schema.Struct({
  workspaceId: Workspace.fields.id,
  workspaceSlug: Workspace.fields.slug,
});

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
    success: JoinedWorkspace,
  }
);

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
