import type { AppRpcs } from "@recount/protocol/rpc";
import { Duration, Effect } from "effect";
import type { Headers } from "effect/http";
import { Atom, Reactivity } from "effect/reactivity";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { withRevalidation } from "./with-revalidation.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

export type AppRpcOf<Tag extends Rpc.Tag<AppRpc>> = Rpc.ExtractTag<AppRpc, Tag>;

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  AppRpcOf<Tag>
>;

export type RpcResult<Tag extends Rpc.Tag<AppRpc>> = Effect.Effect<
  Rpc.Success<AppRpcOf<Tag>>,
  Rpc.Error<AppRpcOf<Tag>> | RpcClientError.RpcClientError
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

type AppRpcRequest = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  payload: RpcPayload<Tag>,
  options: { readonly headers?: Headers.Input }
) => RpcResult<Tag>;

export const rpcRequest = Effect.fnUntraced(function* <
  Tag extends Rpc.Tag<AppRpc>,
>(
  tag: Tag,
  payload: RpcPayload<Tag>,
  options: { readonly headers?: Headers.Input } = {}
) {
  // SAFETY: AppRpcRequest states the flat client's own result for one tag.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- TypeScript cannot resolve the flat client's result for a generic tag.
  const appRpcClient = (yield* AppRpcClient) as AppRpcRequest;

  return yield* appRpcClient(tag, payload, options);
});

export const rpcMutation = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: ReadonlyArray<string> }
) =>
  Effect.fn(tag)(function* (payload: RpcPayload<Tag>) {
    return yield* rpcRequest(tag, payload).pipe(
      Reactivity.mutation(reactivityKeys)
    );
  });
