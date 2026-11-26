import { WorkspaceBusyError } from "@recount/kernel";
import { Duration, Effect, Schema } from "effect";
import type { Headers } from "effect/http";
import { Atom, Reactivity } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import { AppRpcClient, MutationRpcClient } from "#runtime/app-rpc-client.ts";
import type { AppRpc, AppRpcPayload } from "#runtime/app-rpc-client.ts";
import { retryUnlessDesktopOutdated } from "#runtime/retry-unless-desktop-outdated.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  Rpc.ExtractTag<AppRpc, Tag>
>;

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

export const rpcMutation = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  {
    reactivityKeys,
    headers,
  }: {
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
  }
) =>
  appAtomRuntime.fn<AppRpcPayload<Tag>>()(
    Effect.fnUntraced(function* (payload, get: Atom.FnContext) {
      const mutationRpcClient = yield* MutationRpcClient;
      const reactivity = yield* Reactivity.Reactivity;

      const request = retryUnlessDesktopOutdated(
        mutationRpcClient.send(
          tag,
          payload,
          headers === undefined ? {} : { headers }
        ),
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
