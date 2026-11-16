import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import {
  EmailAddress,
  generateUuid,
  workspaceMembersWith,
  TaggedCommand,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

export const SendWorkspaceInvitationCommand = TaggedCommand(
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
