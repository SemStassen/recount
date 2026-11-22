import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc";
import {
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/protocol/rpc/errors";
import {
  SendWorkspaceInvitationCommand,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "@recount/runtime-server/workspace-invitation";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const workspaceInvitationManagementRpcHandlersLayer =
  WorkspaceInvitationManagementRpcs.toLayer({
    "workspace-invitation/list-pending": Effect.fn(
      "Rpc.WorkspaceInvitation.listPending"
    )(
      function* () {
        const workspaceInvitationManagementQueries =
          yield* WorkspaceInvitationManagementQueries;

        return yield* workspaceInvitationManagementQueries.listPending;
      },
      withWorkspaceExecution,
      Effect.catchTags({
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
      })
    ),
    "workspace-invitation/send": Effect.fn("Rpc.WorkspaceInvitation.send")(
      function* (payload) {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        const command = yield* SendWorkspaceInvitationCommand.makeEffect({
          input: payload,
        });

        return yield* workspaceInvitationManagementOperations.send(command);
      },
      withWorkspaceExecution,
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "workspace-invitation/WorkspaceInvitationAlreadyMemberError": () =>
          Effect.fail(new WorkspaceInvitationAlreadyMemberError()),
      })
    ),
    "workspace-invitation/resend": Effect.fn("Rpc.WorkspaceInvitation.resend")(
      function* (payload) {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        const command = yield* ResendWorkspaceInvitationCommand.makeEffect({
          input: payload,
        });

        return yield* workspaceInvitationManagementOperations.resend(command);
      },
      withWorkspaceExecution,
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
          Effect.fail(new WorkspaceInvitationNotFoundError()),
        "workspace-invitation/WorkspaceInvitationNotPendingError": (error) =>
          Effect.fail(
            new WorkspaceInvitationNotPendingError({ status: error.status })
          ),
      })
    ),
    "workspace-invitation/revoke": Effect.fn("Rpc.WorkspaceInvitation.revoke")(
      function* (payload) {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        const command = yield* RevokeWorkspaceInvitationCommand.makeEffect({
          input: payload,
        });

        return yield* workspaceInvitationManagementOperations.revoke(command);
      },
      withWorkspaceExecution,
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
          Effect.fail(new WorkspaceInvitationNotFoundError()),
        "workspace-invitation/WorkspaceInvitationNotPendingError": (error) =>
          Effect.fail(
            new WorkspaceInvitationNotPendingError({ status: error.status })
          ),
      })
    ),
  });
