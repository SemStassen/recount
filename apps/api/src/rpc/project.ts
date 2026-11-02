import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import { ProjectNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ProjectQueries } from "@recount/runtime-server/project";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const projectRpcHandlersLayer = ProjectRpcs.toLayer({
  "v1/project/get": withWorkspaceExecution(
    Effect.fn("Rpc.Project.get")(
      function* (payload) {
        const projectQueries = yield* ProjectQueries;

        return yield* projectQueries.getById(payload.id);
      },
      Effect.catchTags({
        "project/ProjectNotFoundError": () =>
          Effect.fail(ProjectNotFoundError.make()),
      })
    )
  ),
  "v1/project/list": withWorkspaceExecution(
    Effect.fn("Rpc.Project.list")(function* () {
      const projectQueries = yield* ProjectQueries;

      return yield* projectQueries.list;
    })
  ),
});
