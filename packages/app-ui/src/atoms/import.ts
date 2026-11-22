import type { IntegrationId, WorkspaceId } from "@recount/kernel";
import { ExternalScope } from "@recount/protocol/rpc/v1";
import { Effect, Schema } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcPayload } from "./rpc.ts";
import {
  inWorkspace,
  workspaceHeaders,
  workspaceMutation,
} from "./workspace-rpc.ts";

const importedReactivityKeys = workspaceReactivityKeys("clients", "projects");

export const applyIntegrationImportMutation = Effect.fn(
  "applyIntegrationImportMutation"
)(function* (workspaceId: WorkspaceId, id: IntegrationId) {
  const appRpcClient = yield* AppRpcClient;

  return yield* inWorkspace(
    workspaceId,
    importedReactivityKeys,
    appRpcClient("v1/import/apply-integration", { id })
  );
});

export const listExternalScopesMutation = workspaceMutation(
  AppRpcClient.mutation("v1/import/list-external-scopes"),
  {
    schema: Schema.Array(ExternalScope),
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = Effect.fn("previewImportMutation")(
  function* (
    workspaceId: WorkspaceId,
    payload: RpcPayload<"v1/import/preview">
  ) {
    const appRpcClient = yield* AppRpcClient;

    return yield* appRpcClient("v1/import/preview", payload, {
      headers: workspaceHeaders(workspaceId),
    });
  }
);

export const applyImportMutation = Effect.fn("applyImportMutation")(function* (
  workspaceId: WorkspaceId,
  payload: RpcPayload<"v1/import/apply">
) {
  const appRpcClient = yield* AppRpcClient;

  return yield* inWorkspace(
    workspaceId,
    importedReactivityKeys,
    appRpcClient("v1/import/apply", payload)
  );
});
