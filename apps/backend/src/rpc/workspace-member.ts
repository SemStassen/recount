import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceMemberQueries } from "@recount/runtime-server/modules/workspace-member";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const WorkspaceMembersRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/list": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.list")(
      function* () {
        const queries = yield* WorkspaceMemberQueries;

        return yield* queries.list;
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
