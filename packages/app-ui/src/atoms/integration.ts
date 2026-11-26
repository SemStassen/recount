import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  (payload: RpcPayload<"integration/ConnectIntegration">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "integration/ConnectIntegration",
        payload,
        options
      );
    }),
  { reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = workspaceMutation(
  (payload: RpcPayload<"integration/DisconnectIntegration">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "integration/DisconnectIntegration",
        payload,
        options
      );
    }),
  { reactivityKeys: integrationsReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: integrationsReactivityKeys,
});
