import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "@recount/domain/import";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { commandMutation } from "#sync/command-mutation.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const applyIntegrationImportMutation = commandMutation(
  ApplyIntegrationImportCommand
);

export const listExternalScopesMutation = workspaceMutation(
  AppRpcClient.mutation("import/list-external-scopes"),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = workspaceMutation(
  AppRpcClient.mutation("import/preview"),
  { reactivityKeys: workspaceReactivityKeys() }
);

export const applyImportMutation = commandMutation(ApplyImportCommand);
