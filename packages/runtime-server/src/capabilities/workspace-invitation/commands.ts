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
