import {
  WorkspaceInvitationManagementQueryRpcs,
  WorkspaceInvitationManagementServerOnlyCommandRpcs,
} from "@recount/protocol/rpc/workspace-invitation-management";
import { Effect, Layer } from "effect";

import { WorkspaceInvitationManagementQueries } from "#capabilities/workspace-invitation";
import { withWorkspaceExecution } from "#execution";

import { workspaceServerOnlyCommandRpcHandler } from "./workspace-server-only-command-rpc-handler.ts";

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
  WorkspaceInvitationManagementServerOnlyCommandRpcs.toLayer({
    "workspace-invitation/SendWorkspaceInvitation":
      workspaceServerOnlyCommandRpcHandler,
    "workspace-invitation/ResendWorkspaceInvitation":
      workspaceServerOnlyCommandRpcHandler,
    "workspace-invitation/RevokeWorkspaceInvitation":
      workspaceServerOnlyCommandRpcHandler,
  })
);
