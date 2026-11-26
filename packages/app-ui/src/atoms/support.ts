import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { rpcMutation } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";
import { workspaceHeaders } from "./workspace-rpc.ts";

export const sendSupportMessageMutation = Atom.family(
  (workspaceId: WorkspaceId) =>
    rpcMutation(
      (payload: RpcPayload<"support/send-message">, options) =>
        Effect.gen(function* () {
          const appRpcClient = yield* AppRpcClient;

          return yield* appRpcClient("support/send-message", payload, options);
        }),
      { reactivityKeys: [], headers: workspaceHeaders(workspaceId) }
    )
);
