import { ProjectRpcs } from "@recount/protocol/rpc";
import { ProjectNotFoundError } from "@recount/protocol/rpc/errors";
import { ProjectQueries } from "@recount/runtime-server/project";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const projectRpcHandlersLayer = ProjectRpcs.toLayer({
  "project/get": Effect.fn("Rpc.Project.get")(
    function* (payload) {
      const projectQueries = yield* ProjectQueries;

      return yield* projectQueries.getById(payload.id);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "project/ProjectNotFoundError": () =>
        Effect.fail(new ProjectNotFoundError()),
    })
  ),
  "project/list": Effect.fn("Rpc.Project.list")(function* () {
    const projectQueries = yield* ProjectQueries;

    return yield* projectQueries.list;
  }, withWorkspaceExecution),
});
