import type {
  CommandEnvelopeOf,
  ServerOnlyCommand,
} from "@recount/domain/command";
import { Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const serverOnlyCommandRpcHandler = Effect.fn(
  "Rpc.serverOnlyCommandRpcHandler"
)(function* <Command extends ServerOnlyCommand>(
  envelope: CommandEnvelopeOf<Command>
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

  return yield* workspaceCommandDispatcher.dispatchServerOnly(envelope);
}, withWorkspaceExecution);
