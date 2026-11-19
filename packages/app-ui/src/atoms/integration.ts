import { IntegrationSummary } from "@recount/protocol/rpc/v1";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/connect"),
  { schema: IntegrationSummary, reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/disconnect"),
  { schema: Schema.Void, reactivityKeys: integrationsReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  schema: Schema.Array(IntegrationSummary),
  reactivityKeys: integrationsReactivityKeys,
});
