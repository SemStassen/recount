import {
  ImportResult,
  ImportPreview,
  IntegrationImportResult,
  ExternalScope,
} from "@recount/protocol/rpc/v1";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const applyIntegrationImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/apply-integration"),
  {
    schema: IntegrationImportResult,
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);

export const listExternalScopesMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/list-external-scopes"),
  {
    schema: Schema.Array(ExternalScope),
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/preview"),
  { schema: ImportPreview, reactivityKeys: workspaceReactivityKeys() }
);

export const applyImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/apply"),
  {
    schema: ImportResult,
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);
