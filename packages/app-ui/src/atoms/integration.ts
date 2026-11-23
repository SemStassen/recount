import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  "integration/connect",
  { reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = workspaceMutation(
  "integration/disconnect",
  { reactivityKeys: integrationsReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: integrationsReactivityKeys,
});
