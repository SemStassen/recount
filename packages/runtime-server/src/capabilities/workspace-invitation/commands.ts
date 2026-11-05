import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import {
  EmailAddress,
  generateUuid,
  requiresPermission,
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
    access: requiresPermission("manageMembers"),
    rejects: [WorkspaceInvitationAlreadyMemberError],
  }
);

export type InviteWorkspaceMemberCommand =
  typeof InviteWorkspaceMemberCommand.Type;

export const RevokeWorkspaceInvitationCommand = TaggedCommand(
  "workspace-invitation/RevokeWorkspaceInvitation",
  { id: WorkspaceInvitationId },
  {
    access: requiresPermission("manageMembers"),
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
