import type { IntegrationId, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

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
    appRpcClient("import/apply-integration", { id })
  );
});

export const listExternalScopesMutation = workspaceMutation(
  AppRpcClient.mutation("import/list-external-scopes"),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = Effect.fn("previewImportMutation")(
  function* (workspaceId: WorkspaceId, payload: RpcPayload<"import/preview">) {
    const appRpcClient = yield* AppRpcClient;

    return yield* appRpcClient("import/preview", payload, {
      headers: workspaceHeaders(workspaceId),
    });
  }
);

export const applyImportMutation = Effect.fn("applyImportMutation")(function* (
  workspaceId: WorkspaceId,
  payload: RpcPayload<"import/apply">
) {
  const appRpcClient = yield* AppRpcClient;

  return yield* inWorkspace(
    workspaceId,
    importedReactivityKeys,
    appRpcClient("import/apply", payload)
  );
});
