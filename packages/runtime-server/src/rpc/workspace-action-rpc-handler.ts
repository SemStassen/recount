import type { ActionCommand, CommandEnvelopeOf } from "@recount/domain/command";
import { Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const workspaceActionRpcHandler = Effect.fn(
  "Rpc.workspaceActionRpcHandler"
)(function* <Command extends ActionCommand>(
  envelope: CommandEnvelopeOf<Command>
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

  return yield* workspaceCommandDispatcher.dispatchAction(envelope);
}, withWorkspaceExecution);
