import { IntegrationSummary } from "@recount/protocol/rpc/v1";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const createIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/create"),
  { schema: IntegrationSummary, reactivityKeys: integrationsReactivityKeys }
);

export const deleteIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/delete"),
  { schema: Schema.Void, reactivityKeys: integrationsReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  schema: Schema.Array(IntegrationSummary),
  reactivityKeys: integrationsReactivityKeys,
});
