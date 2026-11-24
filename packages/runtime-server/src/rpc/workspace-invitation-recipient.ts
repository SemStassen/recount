import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/workspace-invitation-recipient";
import { Effect } from "effect";

import { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";
import { withUserExecution } from "#execution";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/AcceptWorkspaceInvitation": Effect.fn(
      "Rpc.WorkspaceInvitation.accept"
    )(function* (command) {
      const workspaceInvitationRecipientOperations =
        yield* WorkspaceInvitationRecipientOperations;

      return yield* workspaceInvitationRecipientOperations.accept(command);
    }, withUserExecution),
  });
