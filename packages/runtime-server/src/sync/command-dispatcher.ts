import type {
  SyncCommand,
  SyncCommandEnvelope,
  SyncCommandRejection,
} from "@recount/domain/sync";
import { SyncCommandOperations } from "@recount/domain/sync/operations";
import { Context, Effect, Layer } from "effect";

import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import { CommandLog } from "./command-log.ts";

type CommandReceipt = "Applied" | "Duplicate" | "Conflict";

export const makeLogAndApply = Effect.gen(function* () {
  const commandLog = yield* CommandLog;
  const syncCommandOperations = yield* SyncCommandOperations;

  return Effect.fnUntraced(function* <Command extends SyncCommand>(
    envelope: SyncCommandEnvelope & { readonly command: Command }
  ): Effect.fn.Return<CommandReceipt, SyncCommandRejection<Command>> {
    const status = yield* commandLog.append(envelope);

    if (status !== "Inserted") {
      return status;
    }

    yield* syncCommandOperations.apply(envelope.command);

    return "Applied";
  });
});

interface CommandDispatcherShape {
  /** Applies a pushed Sync Command and appends it to the Command Log in one locked transaction. */
  readonly dispatch: <Command extends SyncCommand>(
    envelope: SyncCommandEnvelope & { readonly command: Command }
  ) => Effect.Effect<
    CommandReceipt,
    SyncCommandRejection<Command> | WorkspaceTransactionError
  >;
}

export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const workspaceTransaction = yield* WorkspaceTransaction;
      const logAndApply = yield* makeLogAndApply;

      return CommandDispatcher.of({
        dispatch: Effect.fn("CommandDispatcher.dispatch")(function* (envelope) {
          return yield* logAndApply(envelope);
        }, workspaceTransaction.withTransaction),
      });
    })
  );
}
