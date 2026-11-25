import { SyncCommandEnvelope } from "@recount/domain/sync";
import type { SyncCommand } from "@recount/domain/sync";
import type { CommandSchema, WorkspacePermission } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import { makeLogAndApply } from "./command-dispatcher.ts";

/**
 * Dispatches only the Sync Commands that these permissions cover. A nested rejection is a defect
 * so a coordinator cannot catch it and commit a logged-but-unapplied Command.
 */
export type DispatchWithin<Permission extends WorkspacePermission> = <
  Command extends PermittedSyncCommand<Permission>,
>(
  command: Command
) => Effect.Effect<void>;

type PermittedSyncCommand<Permission extends WorkspacePermission> = {
  [
    Tag in keyof typeof SyncCommand.cases
  ]: (typeof SyncCommand.cases)[Tag]["access"]["permissions"][number] extends Permission
    ? (typeof SyncCommand.cases)[Tag]["Type"]
    : never;
}[keyof typeof SyncCommand.cases];

interface NestedCommandDispatcherShape {
  /** Runs an all-or-nothing coordinator workflow inside a verified, locked Workspace transaction. */
  readonly withTransaction: <Command extends CommandSchema, A, E, R>(
    command: Command,
    work: (
      dispatch: DispatchWithin<Command["access"]["permissions"][number]>
    ) => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | WorkspaceTransactionError, R>;
}

export class NestedCommandDispatcher extends Context.Service<
  NestedCommandDispatcher,
  NestedCommandDispatcherShape
>()("@recount/runtime-server/NestedCommandDispatcher") {
  static readonly layer = Layer.effect(
    NestedCommandDispatcher,
    Effect.gen(function* () {
      const workspaceTransaction = yield* WorkspaceTransaction;
      const logAndApply = yield* makeLogAndApply;

      return NestedCommandDispatcher.of({
        withTransaction: Effect.fn("NestedCommandDispatcher.withTransaction")(
          function* (_command, work) {
            return yield* workspaceTransaction.withTransaction(
              work((nestedCommand) =>
                logAndApply(
                  SyncCommandEnvelope.make({ command: nestedCommand })
                ).pipe(
                  Effect.flatMap((receipt) =>
                    receipt === "Applied"
                      ? Effect.void
                      : Effect.die(
                          new Error(
                            `Generated nested CommandId received ${receipt}.`
                          )
                        )
                  ),
                  Effect.orDie
                )
              )
            );
          }
        ),
      });
    })
  );
}
