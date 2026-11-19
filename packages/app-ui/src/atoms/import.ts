import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const applyIntegrationImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/apply-integration"),
  {
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);

export const listExternalScopesMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/list-external-scopes"),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/preview"),
  { reactivityKeys: workspaceReactivityKeys() }
);

export const applyImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/apply"),
  {
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);
