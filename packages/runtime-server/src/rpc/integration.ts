import {
  IntegrationActionRpcs,
  IntegrationQueryRpcs,
} from "@recount/protocol/rpc/integration";
import { Effect, Layer } from "effect";

import { IntegrationQueries } from "#capabilities/integration";
import { withWorkspaceExecution } from "#execution";

import { workspaceActionRpcHandler } from "./workspace-action-rpc-handler.ts";

export const integrationRpcHandlersLayer = Layer.merge(
  IntegrationQueryRpcs.toLayer({
    "integration/list": Effect.fn("Rpc.Integration.list")(function* () {
      const integrationQueries = yield* IntegrationQueries;

      return yield* integrationQueries.list;
    }, withWorkspaceExecution),
  }),
  IntegrationActionRpcs.toLayer({
    "integration/ConnectIntegration": workspaceActionRpcHandler,
    "integration/DisconnectIntegration": workspaceActionRpcHandler,
  })
);
