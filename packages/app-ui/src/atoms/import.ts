import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const applyIntegrationImportMutation = workspaceMutation(
  () => AppRpcClient.mutation("import/ApplyIntegrationImport"),
  {
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);

export const listExternalScopesMutation = workspaceMutation(
  () => AppRpcClient.mutation("import/list-external-scopes"),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = workspaceMutation(
  () => AppRpcClient.mutation("import/preview"),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const applyImportMutation = workspaceMutation(
  () => AppRpcClient.mutation("import/ApplyImport"),
  {
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);
