import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  () => AppRpcClient.mutation("integration/ConnectIntegration"),
  { reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = workspaceMutation(
  () => AppRpcClient.mutation("integration/DisconnectIntegration"),
  { reactivityKeys: integrationsReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: integrationsReactivityKeys,
});
