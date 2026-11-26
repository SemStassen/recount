import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import type { RpcPayload } from "./rpc.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const sendSupportMessageMutation = workspaceMutation(
  (payload: RpcPayload<"support/SendSupportMessage">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "support/SendSupportMessage",
        payload,
        options
      );
    }),
  { reactivityKeys: () => [] }
);
