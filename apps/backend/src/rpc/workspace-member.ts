import { WorkspaceActor } from "@recount/kernel";
import {
  UpdateSelfWorkspaceMemberCommand,
  WorkspaceMemberOperations,
  WorkspaceMemberPatch,
} from "@recount/modules/workspace-member";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceMemberQueries } from "@recount/runtime-server/modules/workspace-member";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const WorkspaceMembersRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/get-self": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.getSelf")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;
        const actor = yield* WorkspaceActor;

        return yield* workspaceMemberQueries.getById(actor.workspaceMemberId);
      },
      Effect.catchTags({
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/workspace-member/update-self": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.updateSelf")(
      function* (payload) {
        const workspaceMemberOperations = yield* WorkspaceMemberOperations;

        const command = yield* UpdateSelfWorkspaceMemberCommand.makeEffect({
          patch: yield* Schema.decodeEffect(WorkspaceMemberPatch)(payload),
        });

        return yield* workspaceMemberOperations.updateSelf(command.patch);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/workspace-member/list": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.list")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;

        return yield* workspaceMemberQueries.list;
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
