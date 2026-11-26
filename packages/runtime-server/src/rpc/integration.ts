import { IntegrationRpcs } from "@recount/protocol/rpc/integration";
import { Effect } from "effect";

import { IntegrationQueries } from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

import { workspaceAction } from "./workspace-action.ts";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "integration/ConnectIntegration": workspaceAction,
  "integration/DisconnectIntegration": workspaceAction,
  "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
    const integrationQueries = yield* IntegrationQueries;

    return yield* integrationQueries.list;
  }, withWorkspaceExecution),
});
