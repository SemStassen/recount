import type { ActionCommand, CommandEnvelopeOf } from "@recount/domain/command";
import { Effect } from "effect";

import { CommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const actionRpcHandler = Effect.fn("Rpc.actionRpcHandler")(function* <
  Command extends ActionCommand,
>(envelope: CommandEnvelopeOf<Command>) {
  const commandDispatcher = yield* CommandDispatcher;

  return yield* commandDispatcher.dispatch(envelope);
}, withWorkspaceExecution);
