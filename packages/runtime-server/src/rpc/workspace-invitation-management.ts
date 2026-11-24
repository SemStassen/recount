import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { WorkspaceInvitationManagementQueries } from "#capabilities/workspace-invitation";
import { withWorkspaceExecution } from "#execution";

export const workspaceInvitationManagementRpcHandlersLayer =
  WorkspaceInvitationManagementRpcs.toLayer({
    "workspace-invitation/list-pending": Effect.fn(
      "Rpc.WorkspaceInvitation.listPending"
    )(function* () {
      const workspaceInvitationManagementQueries =
        yield* WorkspaceInvitationManagementQueries;

      return yield* workspaceInvitationManagementQueries.listPending;
    }, withWorkspaceExecution),
  });
