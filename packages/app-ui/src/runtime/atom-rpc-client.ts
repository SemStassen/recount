import { QueryRpcs } from "@recount/protocol/rpc";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { protocolHttpLayer } from "./protocol-http-layer.ts";

type AtomRpc = RpcGroup.Rpcs<typeof QueryRpcs>;

type AtomRpcsByTag = Rpc.ByTag<AtomRpc>;

/** The tags of the RPCs that atoms call. */
export type AtomRpcTag = keyof AtomRpcsByTag;

export type AtomRpcPayload<Tag extends AtomRpcTag> = Rpc.PayloadConstructor<
  AtomRpcsByTag[Tag]
>;

type AtomRpcResult<Tag extends AtomRpcTag> = Rpc.Success<AtomRpcsByTag[Tag]>;

type AtomRpcFailure<Tag extends AtomRpcTag> =
  | Rpc.Error<AtomRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

export interface AtomRpcOptions {
  readonly headers?: Headers.Input | undefined;
}

/** One RPC call for each RPC that atoms call, under its tag. */
export type AtomRpcCalls = {
  readonly [Tag in AtomRpcTag]: (
    payload: AtomRpcPayload<Tag>,
    options: AtomRpcOptions
  ) => Effect.Effect<AtomRpcResult<Tag>, AtomRpcFailure<Tag>>;
};

interface AtomRpcClientShape {
  readonly send: <Tag extends AtomRpcTag>(
    tag: Tag,
    payload: AtomRpcPayload<Tag>,
    options: AtomRpcOptions
  ) => Effect.Effect<AtomRpcResult<Tag>, AtomRpcFailure<Tag>>;
}

/** The RPCs that atoms call: every RPC except those that carry a Workspace Command. */
export class AtomRpcClient extends Context.Service<
  AtomRpcClient,
  AtomRpcClientShape
>()("@recount/app-ui/AtomRpcClient") {
  static readonly layer = Layer.effect(
    AtomRpcClient,
    Effect.gen(function* () {
      const atomRpcCalls: AtomRpcCalls = yield* RpcClient.make(QueryRpcs);

      return AtomRpcClient.of({
        send: (tag, payload, options) => atomRpcCalls[tag](payload, options),
      });
    })
  ).pipe(Layer.provide(protocolHttpLayer));
}
