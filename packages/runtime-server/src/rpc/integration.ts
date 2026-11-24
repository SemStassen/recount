import { IntegrationRpcs } from "@recount/protocol/rpc/integration";
import { Effect } from "effect";

import {
  IntegrationOperations,
  IntegrationQueries,
} from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "integration/ConnectIntegration": Effect.fn("Rpc.Integration.connect")(
    function* (command) {
      const integrationOperations = yield* IntegrationOperations;

      return yield* integrationOperations.connect(command);
    },
    withWorkspaceExecution
  ),
  "integration/DisconnectIntegration": Effect.fn("Rpc.Integration.disconnect")(
    function* (command) {
      const integrationOperations = yield* IntegrationOperations;

      return yield* integrationOperations.disconnect(command);
    },
    withWorkspaceExecution
  ),
  "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
    const integrationQueries = yield* IntegrationQueries;

    return yield* integrationQueries.list;
  }, withWorkspaceExecution),
});
