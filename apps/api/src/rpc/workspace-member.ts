import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceMemberQueries } from "@recount/runtime-server/workspace-member";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const workspaceMemberRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/get-self": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.getSelf")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;
        const workspaceActor = yield* WorkspaceActor;

        return yield* workspaceMemberQueries.getById(
          workspaceActor.workspaceMemberId
        );
      },
      Effect.catchTags({
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(HttpApiError.Forbidden.make()),
      })
    )
  ),
  "v1/workspace-member/list": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.list")(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      return yield* workspaceMemberQueries.list;
    })
  ),
});
