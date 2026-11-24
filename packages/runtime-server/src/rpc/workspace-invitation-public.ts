import { WorkspaceInvitationPublicRpcs } from "@recount/protocol/rpc";
import { Effect, Layer } from "effect";

import { WorkspaceInvitationRecipientQueries } from "#capabilities/workspace-invitation";

export const workspaceInvitationPublicRpcHandlersLayer =
  WorkspaceInvitationPublicRpcs.toLayer({
    "workspace-invitation/get": Effect.fn("Rpc.WorkspaceInvitation.get")(
      function* ({ workspaceInvitationId }) {
        const workspaceInvitationRecipientQueries =
          yield* WorkspaceInvitationRecipientQueries;

        return yield* workspaceInvitationRecipientQueries.getById(
          workspaceInvitationId
        );
      }
    ),
  }).pipe(Layer.provide(WorkspaceInvitationRecipientQueries.layer));
