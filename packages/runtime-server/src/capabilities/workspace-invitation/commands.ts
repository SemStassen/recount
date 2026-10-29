import {
  EmailAddress,
  generateUuid,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

export const InviteWorkspaceMemberCommand = Schema.Struct({
  id: WorkspaceInvitationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => WorkspaceInvitationId.make(generateUuid()))
    )
  ),
  email: EmailAddress,
});

export type InviteWorkspaceMemberCommand =
  typeof InviteWorkspaceMemberCommand.Type;

export const RevokeWorkspaceInvitationCommand = Schema.Struct({
  id: WorkspaceInvitationId,
});

export type RevokeWorkspaceInvitationCommand =
  typeof RevokeWorkspaceInvitationCommand.Type;

export const AcceptWorkspaceInvitationCommand = Schema.Struct({
  id: WorkspaceInvitationId,
});

export type AcceptWorkspaceInvitationCommand =
  typeof AcceptWorkspaceInvitationCommand.Type;
