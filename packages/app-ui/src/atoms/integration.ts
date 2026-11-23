import type { IntegrationId, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import {
  inWorkspace,
  workspaceMutation,
  workspaceQuery,
} from "./workspace-rpc.ts";

const integrationsReactivityKeys = workspaceReactivityKeys("integrations");

export const connectIntegrationMutation = workspaceMutation(
  AppRpcClient.mutation("integration/connect"),
  { reactivityKeys: integrationsReactivityKeys }
);

export const disconnectIntegrationMutation = Effect.fn(
  "disconnectIntegrationMutation"
)(function* (workspaceId: WorkspaceId, id: IntegrationId) {
  const appRpcClient = yield* AppRpcClient;

  yield* inWorkspace(
    workspaceId,
    integrationsReactivityKeys,
    appRpcClient("integration/disconnect", { id })
  );
});

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: integrationsReactivityKeys,
});
