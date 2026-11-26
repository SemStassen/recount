import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const applyIntegrationImportMutation = workspaceMutation(
  (payload: RpcPayload<"import/ApplyIntegrationImport">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "import/ApplyIntegrationImport",
        payload,
        options
      );
    }),
  {
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);

export const listExternalScopesMutation = workspaceMutation(
  (payload: RpcPayload<"import/list-external-scopes">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "import/list-external-scopes",
        payload,
        options
      );
    }),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const previewImportMutation = workspaceMutation(
  (payload: RpcPayload<"import/preview">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient("import/preview", payload, options);
    }),
  {
    reactivityKeys: workspaceReactivityKeys(),
  }
);

export const applyImportMutation = workspaceMutation(
  (payload: RpcPayload<"import/ApplyImport">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient("import/ApplyImport", payload, options);
    }),
  {
    reactivityKeys: workspaceReactivityKeys("clients", "projects"),
  }
);
