import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/workspace-invitation-recipient";

import { userCommandRpcHandler } from "./user-command-rpc-handler.ts";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/AcceptWorkspaceInvitation": userCommandRpcHandler,
  });
