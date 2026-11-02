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
} from "@recount/runtime-server/workspace-invitation";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

export const workspaceInvitationRecipientRpcHandlersLayer =
  WorkspaceInvitationRecipientRpcs.toLayer({
    "v1/workspace-invitation/accept": withUserExecution(
      Effect.fn("Rpc.WorkspaceInvitation.accept")(
        function* (payload) {
          const workspaceInvitationRecipientOperations =
            yield* WorkspaceInvitationRecipientOperations;

          const command =
            yield* AcceptWorkspaceInvitationCommand.makeEffect(payload);

          return yield* workspaceInvitationRecipientOperations.accept(command);
        },
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(HttpApiError.BadRequest.make())
        ),
        Effect.catchTags({
          "authorization/AuthorizationError": () =>
            Effect.fail(HttpApiError.Forbidden.make()),
          "workspace/WorkspaceNotFoundError": () =>
            Effect.fail(WorkspaceNotFoundError.make()),
          "workspace-invitation/WorkspaceInvitationNotFoundError": () =>
            Effect.fail(WorkspaceInvitationNotFoundError.make()),
          "workspace-invitation/WorkspaceInvitationNotPendingError": (error) =>
            Effect.fail(
              WorkspaceInvitationNotPendingError.make({ status: error.status })
            ),
          "workspace-invitation/WorkspaceInvitationExpiredError": () =>
            Effect.fail(WorkspaceInvitationExpiredError.make()),
        })
      )
    ),
  });
