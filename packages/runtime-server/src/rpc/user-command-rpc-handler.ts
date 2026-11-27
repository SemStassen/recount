import type { UserCommand } from "@recount/domain/command";
import { Effect } from "effect";

import { UserCommandDispatcher } from "#command";
import { withUserExecution } from "#execution";

export const userCommandRpcHandler = Effect.fn("Rpc.userCommandRpcHandler")(
  function* <Command extends UserCommand>(command: Command) {
    const userCommandDispatcher = yield* UserCommandDispatcher;

    return yield* userCommandDispatcher.dispatch(command);
  },
  withUserExecution
);
