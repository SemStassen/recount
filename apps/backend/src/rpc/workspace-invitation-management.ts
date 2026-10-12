import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc/v1";
import {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/protocol/rpc/v1/errors";
import {
  CancelWorkspaceInvitationCommand,
  InviteWorkspaceMemberCommand,
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "@recount/runtime-server/modules/workspace-invitation";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const WorkspaceInvitationManagementRpcHandlersLayer =
  WorkspaceInvitationManagementRpcs.toLayer({
    "v1/workspace-invitation/list-pending": withWorkspaceExecution(
      Effect.fn("Rpc.WorkspaceInvitation.listPending")(
        function* () {
          const workspaceInvitationManagementQueries =
            yield* WorkspaceInvitationManagementQueries;

          return yield* workspaceInvitationManagementQueries.listPending;
        },
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/workspace-invitation/invite": withWorkspaceExecution(
      Effect.fn("Rpc.WorkspaceInvitation.invite")(
        function* (payload) {
          const workspaceInvitationManagementOperations =
            yield* WorkspaceInvitationManagementOperations;

          const command =
            yield* InviteWorkspaceMemberCommand.makeEffect(payload);

          return yield* workspaceInvitationManagementOperations.invite(command);
        },
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "workspace-invitation/AlreadyMember": () =>
            Effect.fail(new HttpApiError.Conflict()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/workspace-invitation/cancel": withWorkspaceExecution(
      Effect.fn("Rpc.WorkspaceInvitation.cancel")(
        function* (payload) {
          const workspaceInvitationManagementOperations =
            yield* WorkspaceInvitationManagementOperations;

          const command =
            yield* CancelWorkspaceInvitationCommand.makeEffect(payload);

          return yield* workspaceInvitationManagementOperations.cancel(
            command.id
          );
        },
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
            Effect.fail(new WorkspaceInvitationNotFoundError()),
          "workspace-invitation/WorkspaceInvitationNotPendingError": (error) =>
            Effect.fail(
              new WorkspaceInvitationNotPendingError({ status: error.status })
            ),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
  });
