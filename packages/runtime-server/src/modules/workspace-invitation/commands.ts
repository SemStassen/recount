import {
  EmailAddress,
  generateUUID,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

export const InviteWorkspaceMemberCommand = Schema.Struct({
  id: WorkspaceInvitationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => WorkspaceInvitationId.make(generateUUID()))
    )
  ),
  email: EmailAddress,
});

export type InviteWorkspaceMemberCommand =
  typeof InviteWorkspaceMemberCommand.Type;

export const CancelWorkspaceInvitationCommand = Schema.Struct({
  id: WorkspaceInvitationId,
});

export type CancelWorkspaceInvitationCommand =
  typeof CancelWorkspaceInvitationCommand.Type;

export const AcceptWorkspaceInvitationCommand = Schema.Struct({
  id: WorkspaceInvitationId,
});

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
