import {
  WorkspaceInvitationManagementActionRpcs,
  WorkspaceInvitationManagementQueryRpcs,
} from "@recount/protocol/rpc/workspace-invitation-management";
import { Effect, Layer } from "effect";

import { WorkspaceInvitationManagementQueries } from "#capabilities/workspace-invitation";
import { withWorkspaceExecution } from "#execution";

import { workspaceActionRpcHandler } from "./workspace-action-rpc-handler.ts";

export const workspaceInvitationManagementRpcHandlersLayer = Layer.merge(
  WorkspaceInvitationManagementQueryRpcs.toLayer({
    "workspace-invitation/list-pending": Effect.fn(
      "Rpc.WorkspaceInvitation.listPending"
    )(function* () {
      const workspaceInvitationManagementQueries =
        yield* WorkspaceInvitationManagementQueries;

      return yield* workspaceInvitationManagementQueries.listPending;
    }, withWorkspaceExecution),
  }),
  WorkspaceInvitationManagementActionRpcs.toLayer({
    "workspace-invitation/SendWorkspaceInvitation": workspaceActionRpcHandler,
    "workspace-invitation/ResendWorkspaceInvitation": workspaceActionRpcHandler,
    "workspace-invitation/RevokeWorkspaceInvitation": workspaceActionRpcHandler,
  })
);
