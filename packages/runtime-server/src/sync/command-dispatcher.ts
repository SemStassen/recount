import { WorkspaceCommandOperations } from "@recount/domain/sync";
import type {
  WorkspaceCommand,
  WorkspaceCommandFailure,
} from "@recount/domain/sync";
import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { CommandLogRepository } from "./command-log-repository.ts";
import { CommandOrderLock } from "./command-order-lock.ts";

/** What dispatching a Command did. `Duplicate` means an earlier push already applied it. */
type CommandReceipt = "Applied" | "Duplicate";

interface CommandDispatcherShape {
  /**
   * Applies a Command and appends it to the Command Log in one transaction. A Command that is
   * already in the log does not run again.
   */
  readonly dispatch: <Command extends WorkspaceCommand>(
    command: Command
  ) => Effect.Effect<CommandReceipt, WorkspaceCommandFailure<Command>>;
  /**
   * Runs work that dispatches several Commands in one transaction, all or nothing. It takes the
   * Workspace's write order before the work takes any row lock, so it cannot deadlock with a
   * push that holds the write order and waits for one of those rows.
   */
  readonly runInCommandOrder: <A, E, R>(
    work: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
}

/** The only writer of Workspace data: it orders, logs and applies each Workspace Command. */
export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const commandLogRepository = yield* CommandLogRepository;
      const commandOrderLock = yield* CommandOrderLock;
      const workspaceCommandOperations = yield* WorkspaceCommandOperations;

      return CommandDispatcher.of({
        runInCommandOrder: (work) =>
          transaction.run(commandOrderLock.acquire.pipe(Effect.andThen(work))),
        dispatch: Effect.fn("CommandDispatcher.dispatch")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              yield* commandOrderLock.acquire;

              const inserted = yield* commandLogRepository.insert(command);

              if (!inserted) {
                return "Duplicate";
              }

              yield* workspaceCommandOperations.apply(command);

              return "Applied";
            })
          );
        }),
      });
    })
  );
}
