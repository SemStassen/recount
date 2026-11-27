import { ActionCommand } from "@recount/domain/command";
import { AppRpcs } from "@recount/protocol/rpc";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { protocolHttpLayer } from "./protocol-http-layer.ts";

// A Workspace Command goes only through CommandClient in command/, which makes its envelope once
// and retries it, so this client has no RPC that carries one.
const atomRpcs = AppRpcs.omit(
  "sync/push",
  ...ActionCommand.members.map((command) => command.tag)
);

type AtomRpc = RpcGroup.Rpcs<typeof atomRpcs>;

// Keyed by tag, so a generic tag indexes one RPC; `Rpc.ExtractTag` would resolve to all of them.
type AtomRpcsByTag = { readonly [R in AtomRpc as R["_tag"]]: R };

/** The tags of the RPCs that atoms call. */
export type AtomRpcTag = keyof AtomRpcsByTag;

export type AtomRpcPayload<Tag extends AtomRpcTag> = Rpc.PayloadConstructor<
  AtomRpcsByTag[Tag]
>;

export type AtomRpcResult<Tag extends AtomRpcTag> = Rpc.Success<
  AtomRpcsByTag[Tag]
>;

export type AtomRpcFailure<Tag extends AtomRpcTag> =
  | Rpc.Error<AtomRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

export interface AtomRpcOptions {
  readonly headers?: Headers.Input | undefined;
}

/** One RPC call for each RPC that atoms call, under its tag. */
type AtomRpcCalls = {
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
      const atomRpcCalls: AtomRpcCalls = yield* RpcClient.make(atomRpcs);

      return AtomRpcClient.of({
        send: (tag, payload, options) => atomRpcCalls[tag](payload, options),
      });
    })
  ).pipe(Layer.provide(protocolHttpLayer));
}
