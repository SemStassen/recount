import type {
  ServerOnlyCommand,
  ServerOnlyCommands,
  CommandEnvelopeOf,
} from "@recount/domain/command";
import { ServerOnlyCommandRpcs, SyncClientRpcs } from "@recount/protocol/rpc";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

type SyncPushRpc = RpcGroup.Rpcs<typeof SyncClientRpcs>;

type ServerOnlyCommandRpc = RpcGroup.Rpcs<typeof ServerOnlyCommandRpcs>;

type ServerOnlyCommandRpcsByTag = Rpc.ByTag<ServerOnlyCommandRpc>;

/**
 * The tags of the RPCs that send a Server-only Command in its envelope. Each indexes `ServerOnlyCommands` below and
 * each Server-only Command's tag indexes `ServerOnlyCommandRpcsByTag`, so a Server-only Command without its RPC, or an RPC whose
 * Command `ServerOnlyCommand` does not register, does not compile.
 */
type ServerOnlyCommandTag = ServerOnlyCommandRpc["_tag"];

export type ServerOnlyResult<Tag extends ServerOnlyCommandTag> = Rpc.Success<
  ServerOnlyCommandRpcsByTag[Tag]
>;

export type ServerOnlyFailure<Tag extends ServerOnlyCommandTag> =
  | Rpc.Error<ServerOnlyCommandRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

export type SyncPushFailure =
  | Rpc.Error<SyncPushRpc>
  | RpcClientError.RpcClientError;

interface CommandRpcOptions {
  readonly headers: Headers.Input;
}

type ServerOnlyCommandRpcCalls = {
  readonly [Tag in ServerOnlyCommandTag]: (
    envelope: CommandEnvelopeOf<ServerOnlyCommands[Tag]["Type"]>,
    options: CommandRpcOptions
  ) => Effect.Effect<ServerOnlyResult<Tag>, ServerOnlyFailure<Tag>>;
};

interface CommandRpcClientShape {
  readonly push: (
    payload: Rpc.Payload<SyncPushRpc>,
    options: CommandRpcOptions
  ) => Effect.Effect<Rpc.Success<SyncPushRpc>, SyncPushFailure>;
  readonly send: <Command extends ServerOnlyCommand>(
    envelope: CommandEnvelopeOf<Command>,
    options: CommandRpcOptions
  ) => Effect.Effect<
    ServerOnlyResult<Command["_tag"]>,
    ServerOnlyFailure<Command["_tag"]>
  >;
}

export class CommandRpcClient extends Context.Service<
  CommandRpcClient,
  CommandRpcClientShape
>()("@recount/app-ui/CommandRpcClient") {
  static readonly layer = Layer.effect(
    CommandRpcClient,
    Effect.gen(function* () {
      const serverOnlyRpcs: ServerOnlyCommandRpcCalls = yield* RpcClient.make(
        ServerOnlyCommandRpcs
      );

      const syncClient = yield* RpcClient.make(SyncClientRpcs);

      const sendTagged = <Tag extends ServerOnlyCommandTag>(
        tag: Tag,
        envelope: CommandEnvelopeOf<ServerOnlyCommands[Tag]["Type"]>,
        options: CommandRpcOptions
      ) => serverOnlyRpcs[tag](envelope, options);

      return CommandRpcClient.of({
        push: (payload, options) => syncClient["sync/push"](payload, options),
        send: <Command extends ServerOnlyCommand>(
          envelope: CommandEnvelopeOf<Command>,
          options: CommandRpcOptions
        ) =>
          sendTagged<Command["_tag"]>(envelope.command._tag, envelope, options),
      });
    })
  );
}
