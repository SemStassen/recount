import {
  IntegrationQueryRpcs,
  IntegrationServerOnlyCommandRpcs,
} from "@recount/protocol/rpc/integration";
import { Effect, Layer } from "effect";

import { IntegrationQueries } from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

import { workspaceServerOnlyCommandRpcHandler } from "./workspace-server-only-command-rpc-handler.ts";

export const integrationRpcHandlersLayer = Layer.merge(
  IntegrationQueryRpcs.toLayer({
    "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
      const integrationQueries = yield* IntegrationQueries;

      return yield* integrationQueries.list;
    }, withWorkspaceExecution),
  }),
  IntegrationServerOnlyCommandRpcs.toLayer({
    "integration/ConnectIntegration": workspaceServerOnlyCommandRpcHandler,
    "integration/DisconnectIntegration": workspaceServerOnlyCommandRpcHandler,
  })
);
