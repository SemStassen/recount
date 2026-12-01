import type {
  ServerOnlyCommand,
  ServerOnlyCommands,
  CommandEnvelopeOf,
} from "@recount/domain/command";
import { SyncClientRpcs } from "@recount/protocol/rpc";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { serverOnlyCommandRpcCalls } from "./server-only-command-rpc-calls.ts";
import type {
  ServerOnlyFailure,
  ServerOnlyResult,
} from "./server-only-command-rpc-calls.ts";

type SyncPushRpc = RpcGroup.Rpcs<typeof SyncClientRpcs>;

export type SyncPushFailure =
  | Rpc.Error<SyncPushRpc>
  | RpcClientError.RpcClientError;

interface CommandRpcOptions {
  readonly headers: Headers.Input;
}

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
      const serverOnlyRpcs = yield* serverOnlyCommandRpcCalls;

      const syncClient = yield* RpcClient.make(SyncClientRpcs);

      const sendTagged = <Tag extends ServerOnlyCommand["_tag"]>(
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
