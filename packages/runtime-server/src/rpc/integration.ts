import { IntegrationRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { IntegrationQueries } from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
    const integrationQueries = yield* IntegrationQueries;

    return yield* integrationQueries.list;
  }, withWorkspaceExecution),
});
