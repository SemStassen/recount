import { outdatedDesktopStatus } from "@recount/protocol/rpc/v1";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import type { Headers } from "effect/http";
import type { Rpc, RpcClientError } from "effect/rpc";

import type { AppRpc } from "../../src/atoms/rpc.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";

type AppRpcTag = Rpc.Tag<AppRpc>;

interface AppRpcCallOptions {
  readonly headers?: Headers.Input | undefined;
}

type AppRpcOf<Tag extends AppRpcTag> = Rpc.ExtractTag<AppRpc, Tag>;

export type AppRpcHandler<Tag extends AppRpcTag> = (
  payload: Rpc.Payload<AppRpcOf<Tag>>,
  options: AppRpcCallOptions
) => Effect.Effect<
  Rpc.Success<AppRpcOf<Tag>>,
  Rpc.Error<AppRpcOf<Tag>> | RpcClientError.RpcClientError
>;

type AppRpcHandlers = {
  readonly [Tag in AppRpcTag]?: AppRpcHandler<Tag>;
};

interface AppRpcCall {
  readonly tag: AppRpcTag;
  readonly payload: unknown;
  readonly options: AppRpcCallOptions | undefined;
}

export interface AppRpcClientFake {
  readonly calls: ReadonlyArray<AppRpcCall>;
  readonly layer: Layer.Layer<AppRpcClient>;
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
    options?: AppRpcCallOptions
  ) => {
    calls.push({ tag, payload, options });

    const handler:
      | ((
          payload: never,
          options: AppRpcCallOptions
        ) => Effect.Effect<
          unknown,
          Rpc.Error<AppRpc> | RpcClientError.RpcClientError
        >)
      | undefined = handlers[tag];

    if (handler === undefined) {
      return Effect.die(new Error(`Unexpected RPC ${tag}`));
    }

    return handler(payload, options ?? {});
  };

  return {
    calls,
    layer: Layer.succeed(
      AppRpcClient,
      // SAFETY: each handler is typed by its tag, so a call reaches only the handler of its own RPC.
      // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's per-tag overloads cannot be implemented by one function.
      call as unknown as AppRpcClient["Service"]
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
