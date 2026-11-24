import { AcceptWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";
import { withUserExecution } from "#execution";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/accept": Effect.fn("Rpc.WorkspaceInvitation.accept")(
      function* (payload) {
        const workspaceInvitationRecipientOperations =
          yield* WorkspaceInvitationRecipientOperations;

        const command = AcceptWorkspaceInvitationCommand.make({
          input: payload,
        });

        return yield* workspaceInvitationRecipientOperations.accept(command);
      },
      withUserExecution
    ),
  });
