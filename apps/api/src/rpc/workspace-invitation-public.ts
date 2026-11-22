import { WorkspaceInvitationPublicRpcs } from "@recount/protocol/rpc";
import { WorkspaceInvitationNotFoundError } from "@recount/protocol/rpc/errors";
import { WorkspaceInvitationRecipientQueries } from "@recount/runtime-server/workspace-invitation";
import { Effect } from "effect";

export const workspaceInvitationPublicRpcHandlersLayer =
  WorkspaceInvitationPublicRpcs.toLayer({
    "workspace-invitation/get": Effect.fn("Rpc.WorkspaceInvitation.get")(
      function* ({ id }) {
        const workspaceInvitationRecipientQueries =
          yield* WorkspaceInvitationRecipientQueries;

        return yield* workspaceInvitationRecipientQueries.getById(id);
      },
      Effect.catchTags({
        "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
          Effect.fail(new WorkspaceInvitationNotFoundError()),
      })
    ),
  });
