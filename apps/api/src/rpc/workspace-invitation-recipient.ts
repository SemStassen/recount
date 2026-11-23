import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc";
import {
  AcceptWorkspaceInvitationCommand,
  WorkspaceInvitationRecipientOperations,
} from "@recount/runtime-server/workspace-invitation";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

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
      })
    ),
  });
