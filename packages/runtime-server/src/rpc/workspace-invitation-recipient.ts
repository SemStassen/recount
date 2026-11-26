import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/workspace-invitation-recipient";

import { userRpcHandler } from "./user-rpc-handler.ts";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/AcceptWorkspaceInvitation": userRpcHandler,
  });
