import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc/workspace-invitation-management";
import { Effect } from "effect";

import { WorkspaceInvitationManagementQueries } from "#capabilities/workspace-invitation";
import { withWorkspaceExecution } from "#execution";

import { actionRpcHandler } from "./action-rpc-handler.ts";

export const workspaceInvitationManagementRpcHandlersLayer =
  WorkspaceInvitationManagementRpcs.toLayer({
    "workspace-invitation/list-pending": Effect.fn(
      "Rpc.WorkspaceInvitation.listPending"
    )(function* () {
      const workspaceInvitationManagementQueries =
        yield* WorkspaceInvitationManagementQueries;

      return yield* workspaceInvitationManagementQueries.listPending;
    }, withWorkspaceExecution),
    "workspace-invitation/SendWorkspaceInvitation": actionRpcHandler,
    "workspace-invitation/ResendWorkspaceInvitation": actionRpcHandler,
    "workspace-invitation/RevokeWorkspaceInvitation": actionRpcHandler,
  });
