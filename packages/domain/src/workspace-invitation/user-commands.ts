import {
  AuthorizationError,
  UserCommand,
  WorkspaceBusyError,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Schema } from "effect";

import { Workspace, WorkspaceNotFoundError } from "#workspace";

import {
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "./workspace-invitation-errors.ts";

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
      WorkspaceBusyError,
    ],
    success: JoinedWorkspace,
  }
);

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
