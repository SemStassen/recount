import type {
  CommandEnvelopeOf,
  ServerOnlyCommands,
} from "@recount/domain/command";
import { ServerOnlyCommandRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import type { CommandRpcOptions } from "./command-rpc-options.ts";

type ServerOnlyCommandRpc = RpcGroup.Rpcs<typeof ServerOnlyCommandRpcs>;

type ServerOnlyCommandRpcsByTag = Rpc.ByTag<ServerOnlyCommandRpc>;

type ServerOnlyCommandTag = ServerOnlyCommandRpc["_tag"];

export type ServerOnlyResult<Tag extends ServerOnlyCommandTag> = Rpc.Success<
  ServerOnlyCommandRpcsByTag[Tag]
>;

export type ServerOnlyFailure<Tag extends ServerOnlyCommandTag> =
  | Rpc.Error<ServerOnlyCommandRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

type ServerOnlyCommandRpcCalls = {
  readonly [Tag in ServerOnlyCommandTag]: (
    envelope: CommandEnvelopeOf<ServerOnlyCommands[Tag]["Type"]>,
    options: CommandRpcOptions
  ) => Effect.Effect<ServerOnlyResult<Tag>, ServerOnlyFailure<Tag>>;
};

export const serverOnlyCommandRpcCalls = RpcClient.make(
  ServerOnlyCommandRpcs
).pipe(Effect.map((calls): ServerOnlyCommandRpcCalls => calls));
