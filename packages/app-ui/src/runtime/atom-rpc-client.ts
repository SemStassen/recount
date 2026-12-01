import type { WorkspaceActor } from "@recount/kernel";
import { QueryRpcs } from "@recount/protocol/rpc";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

type AtomRpc = RpcGroup.Rpcs<typeof QueryRpcs>;

type AtomRpcsByTag = Rpc.ByTag<AtomRpc>;

export type AtomRpcTag = keyof AtomRpcsByTag;

export type WorkspaceAtomRpcTag = {
  [Tag in AtomRpcTag]: WorkspaceActor extends Rpc.ExtractProvides<AtomRpc, Tag>
    ? Tag
    : never;
}[AtomRpcTag];

export type NonWorkspaceAtomRpcTag = Exclude<AtomRpcTag, WorkspaceAtomRpcTag>;

export type AtomRpcPayload<Tag extends AtomRpcTag> = Rpc.PayloadConstructor<
  AtomRpcsByTag[Tag]
>;

type AtomRpcResult<Tag extends AtomRpcTag> = Rpc.Success<AtomRpcsByTag[Tag]>;

type AtomRpcFailure<Tag extends AtomRpcTag> =
  | Rpc.Error<AtomRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

interface AtomRpcOptions {
  readonly headers?: Headers.Input | undefined;
}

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
  );
}
