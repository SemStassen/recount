import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { rpcMutation } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceHeaders } from "./workspace-rpc.ts";

// These read from a provider on request and change nothing, so they refresh no query.
export const listExternalScopesMutation = Atom.family(
  (workspaceId: WorkspaceId) =>
    rpcMutation(
      (payload: RpcPayload<"import/list-external-scopes">, options) =>
        Effect.gen(function* () {
          const appRpcClient = yield* AppRpcClient;

          return yield* appRpcClient(
            "import/list-external-scopes",
            payload,
            options
          );
        }),
      { reactivityKeys: [], headers: workspaceHeaders(workspaceId) }
    )
);

export const previewImportMutation = Atom.family((workspaceId: WorkspaceId) =>
  rpcMutation(
    (payload: RpcPayload<"import/preview">, options) =>
      Effect.gen(function* () {
        const appRpcClient = yield* AppRpcClient;

        return yield* appRpcClient("import/preview", payload, options);
      }),
    { reactivityKeys: [], headers: workspaceHeaders(workspaceId) }
  )
);
