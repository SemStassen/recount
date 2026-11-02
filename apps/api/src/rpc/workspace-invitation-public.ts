import { WorkspaceInvitationPublicRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceInvitationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { WorkspaceInvitationRecipientQueries } from "@recount/runtime-server/workspace-invitation";
import { Effect } from "effect";

export const workspaceInvitationPublicRpcHandlersLayer =
  WorkspaceInvitationPublicRpcs.toLayer({
    "v1/workspace-invitation/get": Effect.fn("Rpc.WorkspaceInvitation.get")(
      function* ({ id }) {
        const workspaceInvitationRecipientQueries =
          yield* WorkspaceInvitationRecipientQueries;

        return yield* workspaceInvitationRecipientQueries.getById(id);
      },
      Effect.catchTags({
        "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
          Effect.fail(WorkspaceInvitationNotFoundError.make()),
      })
    ),
  });
