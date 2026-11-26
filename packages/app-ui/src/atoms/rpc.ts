import { WorkspaceBusyError } from "@recount/kernel";
import type { AppRpcs } from "@recount/protocol/rpc";
import { Duration, Effect, Schema } from "effect";
import type { Headers } from "effect/http";
import { Atom, Reactivity } from "effect/reactivity";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { retryUnlessDesktopOutdated } from "#sync/retry-unless-desktop-outdated.ts";

import { withRevalidation } from "./with-revalidation.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  Rpc.ExtractTag<AppRpc, Tag>
>;

export interface RpcCallOptions {
  readonly headers?: Headers.Input;
}

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

export const rpcQuery = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys?: ReadonlyArray<string> } = {}
) => {
  type Source = ReturnType<typeof AppRpcClient.query<Tag>>;

  const revalidated = Atom.family((source: Source) =>
    source.pipe(withRevalidation)
  );

  return (payload: RpcPayload<Tag>, options: QueryOptions = {}) =>
    revalidated(
      AppRpcClient.query(tag, payload, {
        reactivityKeys,
        timeToLive: Duration.seconds(30),
        ...options,
      })
    );
};

export const rpcMutation = <Payload, Success, Failure>(
  call: (
    payload: Payload,
    options: RpcCallOptions
  ) => Effect.Effect<Success, Failure, AppRpcClient>,
  {
    reactivityKeys,
    headers,
  }: {
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
  }
) =>
  AppRpcClient.runtime.fn<Payload>()(
    Effect.fnUntraced(function* (payload, get: Atom.FnContext) {
      const reactivity = yield* Reactivity.Reactivity;

      const request = retryUnlessDesktopOutdated(
        call(payload, headers === undefined ? {} : { headers }),
        {
          isRetryable: (error) => Schema.is(WorkspaceBusyError)(error),
          atomRegistry: get.registry,
        }
      );

      if (reactivityKeys.length === 0) {
        return yield* request;
      }

      return yield* reactivity.mutation(reactivityKeys, request);
    })
  );
