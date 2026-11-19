import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/connect"),
  { reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/disconnect"),
  { reactivityKeys: integrationsReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  reactivityKeys: integrationsReactivityKeys,
});
