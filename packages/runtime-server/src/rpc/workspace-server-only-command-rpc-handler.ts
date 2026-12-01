import type {
  CommandEnvelopeOf,
  ServerOnlyCommand,
} from "@recount/domain/command";
import { Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const workspaceServerOnlyCommandRpcHandler = Effect.fn(
  "Rpc.workspaceServerOnlyCommandRpcHandler"
)(function* <Command extends ServerOnlyCommand>(
  envelope: CommandEnvelopeOf<Command>
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

  return yield* workspaceCommandDispatcher.dispatchServerOnlyCommand(envelope);
}, withWorkspaceExecution);
