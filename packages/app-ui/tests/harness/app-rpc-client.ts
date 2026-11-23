import { AppRpcs, outdatedDesktopStatus } from "@recount/protocol/rpc";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import type { Rpc, RpcClientError } from "effect/rpc";

import { AppRpcRequest } from "../../src/runtime/app-rpc-client.ts";
import type {
  AppRpc,
  AppRpcOf,
  RpcRequestOptions,
  RpcResult,
} from "../../src/runtime/app-rpc-client.ts";

type AppRpcTag = Rpc.Tag<AppRpc>;

export type AppRpcHandler<Tag extends AppRpcTag> = (
  payload: Rpc.Payload<AppRpcOf<Tag>>,
  options: RpcRequestOptions
) => RpcResult<Tag>;

export type AppRpcHandlers = {
  readonly [Tag in AppRpcTag]?: AppRpcHandler<Tag>;
};

interface AppRpcCall {
  readonly tag: AppRpcTag;
  readonly payload: unknown;
  readonly options: RpcRequestOptions;
}

export interface AppRpcClientFake {
  readonly calls: ReadonlyArray<AppRpcCall>;
  readonly layer: Layer.Layer<AppRpcRequest>;
}

/**
 * Answers the RPCs a test names and records every call. An RPC without a handler dies, so a
 * test fails when the code under test reaches the server in a way the test did not expect.
 */
export function fakeAppRpcClient(handlers: AppRpcHandlers): AppRpcClientFake {
  const calls: Array<AppRpcCall> = [];

  const call = (
    tag: AppRpcTag,
    payload: never,
    options: RpcRequestOptions = {}
  ) => {
    calls.push({ tag, payload, options });

    const handler:
      | ((
          payload: never,
          options: RpcRequestOptions
        ) => Effect.Effect<
          unknown,
          Rpc.Error<AppRpc> | RpcClientError.RpcClientError
        >)
      | undefined = handlers[tag];

    if (handler === undefined) {
      return Effect.die(new Error(`Unexpected RPC ${tag}`));
    }

    return handler(payload, options);
  };

  const client = Object.fromEntries(
    [...AppRpcs.requests.values()].map((rpc) => [
      rpc._tag,
      (payload: never, options: RpcRequestOptions = {}) =>
        call(rpc._tag, payload, options),
    ])
  );

  return {
    calls,
    layer: Layer.succeed(
      AppRpcRequest,
      // SAFETY: the record holds one entry for each RPC of the group, and each handler is typed
      // by its tag.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One dispatcher cannot carry the per-tag result type of every RPC.
      client as AppRpcRequest["Service"]
    ),
  };
}

/** Answers every HTTP request the way the server refuses an outdated desktop build. */
export function refuseOutdatedDesktop() {
  const requests: Array<Request> = [];

  // oxlint-disable-next-line eslint/require-await -- `fetch` returns a Promise, and the fake answers without waiting.
  const fetch: typeof globalThis.fetch = async (input, init) => {
    requests.push(new Request(input, init));

    return new Response(null, { status: outdatedDesktopStatus });
  };

  return {
    requests,
    layer: Layer.succeed(FetchHttpClient.Fetch, fetch),
  };
}
