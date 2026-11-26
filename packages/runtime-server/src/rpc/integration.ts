import { IntegrationRpcs } from "@recount/protocol/rpc/integration";
import { Effect } from "effect";

import { IntegrationQueries } from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

import { actionRpcHandler } from "./action-rpc-handler.ts";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "integration/ConnectIntegration": actionRpcHandler,
  "integration/DisconnectIntegration": actionRpcHandler,
  "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
    const integrationQueries = yield* IntegrationQueries;

    return yield* integrationQueries.list;
  }, withWorkspaceExecution),
});
