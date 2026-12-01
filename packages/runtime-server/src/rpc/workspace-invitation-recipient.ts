import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/workspace-invitation-recipient";
import { Effect } from "effect";

import { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";
import { withUserExecution } from "#execution";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/accept": Effect.fn("Rpc.WorkspaceInvitation.accept")(
      function* ({ workspaceInvitationId }) {
        const workspaceInvitationRecipientOperations =
          yield* WorkspaceInvitationRecipientOperations;

        const workspace =
          yield* workspaceInvitationRecipientOperations.acceptWorkspaceInvitation(
            workspaceInvitationId
          );

        return { workspaceId: workspace.id, workspaceSlug: workspace.slug };
      },
      withUserExecution
    ),
  });
