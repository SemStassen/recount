import { WorkspaceInvitationAlreadyMemberError } from "@recount/domain/workspace-invitation";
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
