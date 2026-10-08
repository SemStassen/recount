import {
  IntegrationSummary,
  ImportProjectsResult,
} from "@recount/protocol/rpc/v1";
import { Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

export const createIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/create"),
  { schema: IntegrationSummary }
);

export const deleteIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/delete"),
  { schema: Schema.Void }
);

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  schema: Schema.Array(IntegrationSummary),
});

export const importIntegrationProjectsMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/importProjects"),
  { schema: ImportProjectsResult }
);
