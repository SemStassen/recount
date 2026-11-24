import { ProjectRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { ProjectQueries } from "#capabilities/project";
import { withWorkspaceExecution } from "#execution";

export const projectRpcHandlersLayer = ProjectRpcs.toLayer({
  "project/get": Effect.fn("Rpc.Project.get")(function* (payload) {
    const projectQueries = yield* ProjectQueries;

    return yield* projectQueries.getById(payload.projectId);
  }, withWorkspaceExecution),
  "project/list": Effect.fn("Rpc.Project.list")(function* () {
    const projectQueries = yield* ProjectQueries;

    return yield* projectQueries.list;
  }, withWorkspaceExecution),
});
