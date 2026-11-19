import type { IntegrationId, WorkspaceId } from "@recount/kernel";
import { IntegrationSummary } from "@recount/protocol/rpc/v1";
import { Effect, Schema } from "effect";
import { Reactivity } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import {
  workspaceHeaders,
  workspaceMutation,
  workspaceQuery,
} from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("v1/integration/connect"),
  { schema: IntegrationSummary, reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = Effect.fn(
  "disconnectIntegrationMutation"
)(function* (workspaceId: WorkspaceId, id: IntegrationId) {
  const appRpcClient = yield* AppRpcClient;

  yield* appRpcClient(
    "v1/integration/disconnect",
    { id },
    { headers: workspaceHeaders(workspaceId) }
  ).pipe(Reactivity.mutation(integrationsReactivityKeys(workspaceId)));
});

export const listIntegrationsQuery = workspaceQuery("v1/integration/list", {
  schema: Schema.Array(IntegrationSummary),
  reactivityKeys: integrationsReactivityKeys,
});
