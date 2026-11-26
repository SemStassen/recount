import type {
  ActionCommand,
  ActionCommands,
  CommandEnvelopeOf,
} from "@recount/domain/command";
import { AppRpcs } from "@recount/protocol/rpc";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { protocolHttpLayer } from "#runtime/app-rpc-client.ts";

type SyncPushRpc = Rpc.ExtractTag<RpcGroup.Rpcs<typeof AppRpcs>, "sync/push">;

type ActionRpc = Extract<
  RpcGroup.Rpcs<typeof AppRpcs>,
  {
    readonly payloadSchema: {
      readonly fields: { readonly command: { readonly lane: "action" } };
    };
  }
>;

// Keyed by tag, so a generic tag indexes one RPC; `Rpc.ExtractTag` would resolve to all of them.
type ActionRpcsByTag = { readonly [R in ActionRpc as R["_tag"]]: R };

/**
 * The tags of the RPCs that send an Action in its envelope. Each indexes `ActionCommands` below and
 * each Action's tag indexes `ActionRpcsByTag`, so an Action without its RPC, or an RPC whose
 * Command `ActionCommand` does not register, does not compile.
 */
type ActionCommandTag = ActionRpc["_tag"];

export type ActionResult<Tag extends ActionCommandTag> = Rpc.Success<
  ActionRpcsByTag[Tag]
>;

export type ActionFailure<Tag extends ActionCommandTag> =
  | Rpc.Error<ActionRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

export type SyncPushFailure =
  | Rpc.Error<SyncPushRpc>
  | RpcClientError.RpcClientError;

interface CommandRpcOptions {
  readonly headers: Headers.Input;
}

/** One RPC call for each Action, under its tag. */
type ActionRpcCalls = {
  readonly [Tag in ActionCommandTag]: (
    envelope: CommandEnvelopeOf<ActionCommands[Tag]["Type"]>,
    options: CommandRpcOptions
  ) => Effect.Effect<ActionResult<Tag>, ActionFailure<Tag>>;
};

interface CommandRpcClientShape {
  /** Sends `sync/push`, which only the outbox calls. */
  readonly push: (
    payload: Rpc.Payload<SyncPushRpc>,
    options: CommandRpcOptions
  ) => Effect.Effect<Rpc.Success<SyncPushRpc>, SyncPushFailure>;
  /** Sends an Action in its envelope as its own RPC. */
  readonly send: <Command extends ActionCommand>(
    envelope: CommandEnvelopeOf<Command>,
    options: CommandRpcOptions
  ) => Effect.Effect<
    ActionResult<Command["_tag"]>,
    ActionFailure<Command["_tag"]>
  >;
}

/**
 * The RPCs that carry a Workspace Command, which the `AppRpcClient` and `MutationRpcClient` of
 * atoms leave out.
 */
export class CommandRpcClient extends Context.Service<
  CommandRpcClient,
  CommandRpcClientShape
>()("@recount/app-ui/CommandRpcClient") {
  static readonly layer = Layer.effect(
    CommandRpcClient,
    Effect.gen(function* () {
      const client = yield* RpcClient.make(AppRpcs);
      const actionRpcs: ActionRpcCalls = client;

      const sendTagged = <Tag extends ActionCommandTag>(
        tag: Tag,
        envelope: CommandEnvelopeOf<ActionCommands[Tag]["Type"]>,
        options: CommandRpcOptions
      ) => actionRpcs[tag](envelope, options);

      return CommandRpcClient.of({
        push: (payload, options) => client["sync/push"](payload, options),
        send: <Command extends ActionCommand>(
          envelope: CommandEnvelopeOf<Command>,
          options: CommandRpcOptions
        ) =>
          sendTagged<Command["_tag"]>(envelope.command._tag, envelope, options),
      });
    })
  ).pipe(Layer.provide(protocolHttpLayer));
}
