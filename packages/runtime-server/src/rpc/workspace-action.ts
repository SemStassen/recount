import type { ActionCommand } from "@recount/domain/action";
import type { CommandEnvelopeOf } from "@recount/domain/command";
import { Effect } from "effect";

import { CommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const workspaceAction = Effect.fn("Rpc.workspaceAction")(function* <
  Command extends ActionCommand,
>(envelope: CommandEnvelopeOf<Command>) {
  const commandDispatcher = yield* CommandDispatcher;

  return yield* commandDispatcher.dispatch(envelope);
}, withWorkspaceExecution);
