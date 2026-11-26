import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/workspace-invitation-recipient";

import { userAction } from "./user-action.ts";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/AcceptWorkspaceInvitation": userAction,
  });
