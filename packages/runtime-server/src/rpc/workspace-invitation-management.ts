import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc/workspace-invitation-management";
import { Effect } from "effect";

import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "#capabilities/workspace-invitation";
import { withWorkspaceExecution, withWorkspaceUserExecution } from "#execution";

export const workspaceInvitationManagementRpcHandlersLayer =
  WorkspaceInvitationManagementRpcs.toLayer({
    "workspace-invitation/list-pending": Effect.fn(
      "Rpc.WorkspaceInvitation.listPending"
    )(function* () {
      const workspaceInvitationManagementQueries =
        yield* WorkspaceInvitationManagementQueries;

      return yield* workspaceInvitationManagementQueries.listPending;
    }, withWorkspaceExecution),
    "workspace-invitation/SendWorkspaceInvitation": Effect.fn(
      "Rpc.WorkspaceInvitation.send"
    )(function* (command) {
      const workspaceInvitationManagementOperations =
        yield* WorkspaceInvitationManagementOperations;

      return yield* workspaceInvitationManagementOperations.send(command);
    }, withWorkspaceUserExecution),
    "workspace-invitation/ResendWorkspaceInvitation": Effect.fn(
      "Rpc.WorkspaceInvitation.resend"
    )(function* (command) {
      const workspaceInvitationManagementOperations =
        yield* WorkspaceInvitationManagementOperations;

      return yield* workspaceInvitationManagementOperations.resend(command);
    }, withWorkspaceUserExecution),
    "workspace-invitation/RevokeWorkspaceInvitation": Effect.fn(
      "Rpc.WorkspaceInvitation.revoke"
    )(function* (command) {
      const workspaceInvitationManagementOperations =
        yield* WorkspaceInvitationManagementOperations;

      return yield* workspaceInvitationManagementOperations.revoke(command);
    }, withWorkspaceUserExecution),
  });
