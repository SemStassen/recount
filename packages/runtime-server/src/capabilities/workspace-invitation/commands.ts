import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import {
  AuthorizationError,
  EmailAddress,
  generateUuid,
  TaggedCommand,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

export const InviteWorkspaceMemberCommand = TaggedCommand(
  "workspace-invitation/InviteWorkspaceMember",
  {
    id: WorkspaceInvitationId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => WorkspaceInvitationId.make(generateUuid()))
      )
    ),
    email: EmailAddress,
  },
  {
    permission: "manageMembers",
    rejects: [AuthorizationError, WorkspaceInvitationAlreadyMemberError],
  }
);

export type InviteWorkspaceMemberCommand =
  typeof InviteWorkspaceMemberCommand.Type;

export const RevokeWorkspaceInvitationCommand = TaggedCommand(
  "workspace-invitation/RevokeWorkspaceInvitation",
  { id: WorkspaceInvitationId },
  {
    permission: "manageMembers",
    rejects: [
      AuthorizationError,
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
