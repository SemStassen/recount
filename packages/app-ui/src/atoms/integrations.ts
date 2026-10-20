import {
  IntegrationSummary,
  ImportProjectsResult,
} from "@recount/protocol/rpc/v1";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

/** Integrations link and import Projects, so their writes also refresh Projects. */
const integrationWriteReactivityKeys = workspaceReactivityKeys(
  "integrations",
  "projects"
);

export const createIntegrationMutation = workspaceMutation(
  "v1/integration/create",
  { schema: IntegrationSummary, reactivityKeys: integrationWriteReactivityKeys }
);

export const deleteIntegrationMutation = workspaceMutation(
  "v1/integration/delete",
  { schema: Schema.Void, reactivityKeys: integrationWriteReactivityKeys }
);

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  schema: Schema.Array(IntegrationSummary),
  reactivityKeys: integrationsReactivityKeys,
});

export const importIntegrationProjectsMutation = workspaceMutation(
  "v1/integration/importProjects",
  {
    schema: ImportProjectsResult,
    reactivityKeys: integrationWriteReactivityKeys,
  }
);
