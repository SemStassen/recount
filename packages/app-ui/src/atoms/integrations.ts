import {
  ImportResult,
  ImportPreview,
  ImportProjectsResult,
  ExternalScope,
  IntegrationSummary,
} from "@recount/protocol/rpc/v1";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

/** Integrations link and import Projects, so their writes also refresh Projects. */
const integrationWriteReactivityKeys = workspaceReactivityKeys(
  "integrations",
  "projects"
);

export const createIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/create"),
  { schema: IntegrationSummary, reactivityKeys: integrationWriteReactivityKeys }
);

export const deleteIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/delete"),
  { schema: Schema.Void, reactivityKeys: integrationWriteReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  schema: Schema.Array(IntegrationSummary),
  reactivityKeys: integrationsReactivityKeys,
});

export const importIntegrationProjectsMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/import-projects"),
  {
    schema: ImportProjectsResult,
    reactivityKeys: integrationWriteReactivityKeys,
  }
);

export const listExternalScopesMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/list-external-scopes"),
  {
    schema: Schema.Array(ExternalScope),
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/preview-import"),
  { schema: ImportPreview, reactivityKeys: workspaceReactivityKeys() }
);

export const applyImportMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/apply-import"),
  {
    schema: ImportResult,
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);
