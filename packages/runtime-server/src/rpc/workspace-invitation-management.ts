import {
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import {
  SendWorkspaceInvitationCommand,
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "#capabilities/workspace-invitation";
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
    "workspace-invitation/send": Effect.fn("Rpc.WorkspaceInvitation.send")(
      function* (payload) {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        const command = SendWorkspaceInvitationCommand.make({
          input: payload,
        });

        return yield* workspaceInvitationManagementOperations.send(command);
      },
      withWorkspaceExecution
    ),
    "workspace-invitation/resend": Effect.fn("Rpc.WorkspaceInvitation.resend")(
      function* (payload) {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        const command = ResendWorkspaceInvitationCommand.make({
          input: payload,
        });

        return yield* workspaceInvitationManagementOperations.resend(command);
      },
      withWorkspaceExecution
    ),
    "workspace-invitation/revoke": Effect.fn("Rpc.WorkspaceInvitation.revoke")(
      function* (payload) {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        const command = RevokeWorkspaceInvitationCommand.make({
          input: payload,
        });

        return yield* workspaceInvitationManagementOperations.revoke(command);
      },
      withWorkspaceExecution
    ),
  });
