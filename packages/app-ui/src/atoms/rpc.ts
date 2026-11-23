import { Duration, Effect } from "effect";
import { Atom, Reactivity } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import { AppRpcClient, AppRpcRequest } from "#runtime/app-rpc-client.ts";
import type {
  AppRpc,
  NonWorkspaceRpcTag,
  RpcPayload,
  RpcRequestOptions,
} from "#runtime/app-rpc-client.ts";

import { withRevalidation } from "./with-revalidation.ts";

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

export const makeRpcQuery = <Tag extends Rpc.Tag<AppRpc>>(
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

export const rpcQuery = <Tag extends NonWorkspaceRpcTag>(
  tag: Tag,
  options: { readonly reactivityKeys?: ReadonlyArray<string> } = {}
) => makeRpcQuery(tag, options);

export const rpcRequest = Effect.fnUntraced(function* <
  Tag extends Rpc.Tag<AppRpc>,
>(tag: Tag, payload: RpcPayload<Tag>, options: RpcRequestOptions = {}) {
  const appRpcRequest = yield* AppRpcRequest;

  return yield* appRpcRequest[tag](payload, options);
});

export const rpcMutation = <Tag extends NonWorkspaceRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: ReadonlyArray<string> }
) =>
  Effect.fn(tag)(function* (payload: RpcPayload<Tag>) {
    return yield* rpcRequest(tag, payload).pipe(
      Reactivity.mutation(reactivityKeys)
    );
  });
