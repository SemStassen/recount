import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/v1";
import {
  WorkspaceNotFoundError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/protocol/rpc/v1/errors";
import {
  AcceptWorkspaceInvitationCommand,
  WorkspaceInvitationRecipientOperations,
  WorkspaceInvitationRecipientQueries,
} from "@recount/runtime-server/modules/workspace-invitation";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

export const WorkspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "v1/workspace-invitation/get": withUserExecution(
      Effect.fn("Rpc.WorkspaceInvitation.get")(
        function* ({ id }) {
          const workspaceInvitationRecipientQueries =
            yield* WorkspaceInvitationRecipientQueries;

          return yield* workspaceInvitationRecipientQueries.getById(id);
        },
        Effect.catchTags({
          "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
            Effect.fail(new WorkspaceInvitationNotFoundError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/workspace-invitation/accept": withUserExecution(
      Effect.fn("Rpc.WorkspaceInvitation.accept")(
        function* (payload) {
          const workspaceInvitationRecipientOperations =
            yield* WorkspaceInvitationRecipientOperations;

          const command =
            yield* AcceptWorkspaceInvitationCommand.makeEffect(payload);

          return yield* workspaceInvitationRecipientOperations.accept(
            command.id
          );
        },
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "authorization/AuthorizationError": () =>
            Effect.fail(new HttpApiError.Forbidden()),
          "workspace/WorkspaceNotFoundError": () =>
            Effect.fail(new WorkspaceNotFoundError()),
          "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
            Effect.fail(new WorkspaceInvitationNotFoundError()),
          "workspace-invitation/WorkspaceInvitationNotPendingError": (error) =>
            Effect.fail(
              new WorkspaceInvitationNotPendingError({ status: error.status })
            ),
          "workspace-invitation/WorkspaceInvitationExpiredError": () =>
            Effect.fail(new WorkspaceInvitationExpiredError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
  });
