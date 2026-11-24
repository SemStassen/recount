import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "@recount/domain/integration";
import { IntegrationRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import {
  IntegrationOperations,
  IntegrationQueries,
} from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "integration/connect": Effect.fn("Rpc.Integration.connect")(function* (
    payload
  ) {
    const integrationOperations = yield* IntegrationOperations;

    const command = ConnectIntegrationCommand.make({
      input: payload,
    });

    return yield* integrationOperations.connect(command);
  }, withWorkspaceExecution),
  "integration/disconnect": Effect.fn("Rpc.Integration.disconnect")(function* (
    payload
  ) {
    const integrationOperations = yield* IntegrationOperations;

    const command = DisconnectIntegrationCommand.make({
      input: payload,
    });

    return yield* integrationOperations.disconnect(command);
  }, withWorkspaceExecution),
  "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
    const integrationQueries = yield* IntegrationQueries;

    return yield* integrationQueries.list;
  }, withWorkspaceExecution),
});
