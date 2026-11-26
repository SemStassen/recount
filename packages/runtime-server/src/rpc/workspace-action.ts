import type { ActionCommand } from "@recount/domain/action";
import { Effect } from "effect";

import { ActionCommandOperations } from "#action";
import { withWorkspaceExecution } from "#execution";

export const workspaceAction = Effect.fn("Rpc.workspaceAction")(function* <
  Command extends ActionCommand,
>(command: Command) {
  const actionCommandOperations = yield* ActionCommandOperations;

  return yield* actionCommandOperations.apply(command);
}, withWorkspaceExecution);
