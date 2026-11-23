import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc";
import {
  WorkspaceNotFoundError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/protocol/rpc/errors";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import {
  AcceptWorkspaceInvitationCommand,
  WorkspaceInvitationRecipientOperations,
} from "#capabilities/workspace-invitation";

import { withUserExecution } from "../execution/request-execution.ts";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "workspace-invitation/accept": Effect.fn("Rpc.WorkspaceInvitation.accept")(
      function* (payload) {
        const workspaceInvitationRecipientOperations =
          yield* WorkspaceInvitationRecipientOperations;

        const command =
          yield* AcceptWorkspaceInvitationCommand.makeEffect(payload);

        return yield* workspaceInvitationRecipientOperations.accept(command);
      },
      withUserExecution,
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
      })
    ),
  });
