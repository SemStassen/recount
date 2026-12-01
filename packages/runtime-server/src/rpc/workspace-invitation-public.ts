import { WorkspaceInvitationPublicRpcs } from "@recount/protocol/rpc/workspace-invitation-public";
import { Effect, Layer } from "effect";

import { WorkspaceInvitationRecipientQueries } from "#capabilities/workspace-invitation";

export const workspaceInvitationPublicRpcHandlersLayer =
  WorkspaceInvitationPublicRpcs.toLayer({
    "workspace-invitation/get": Effect.fn("Rpc.WorkspaceInvitation.get")(
      function* ({ id }) {
        const workspaceInvitationRecipientQueries =
          yield* WorkspaceInvitationRecipientQueries;

        return yield* workspaceInvitationRecipientQueries.getById(id);
      }
    ),
  }).pipe(Layer.provide(WorkspaceInvitationRecipientQueries.layer));
