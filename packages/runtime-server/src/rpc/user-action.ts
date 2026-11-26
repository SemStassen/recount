import type { UserCommand } from "@recount/domain/user";
import { Effect } from "effect";

import { UserCommandDispatcher } from "#command";
import { withUserExecution } from "#execution";

export const userAction = Effect.fn("Rpc.userAction")(function* <
  Command extends UserCommand,
>(command: Command) {
  const userCommandDispatcher = yield* UserCommandDispatcher;

  return yield* userCommandDispatcher.dispatch(command);
}, withUserExecution);
