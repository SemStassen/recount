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

interface CommandCoordinatorShape {
  readonly withTransaction: <Command extends CommandSchema, A, E, R>(
    command: Command,
    work: (
      dispatch: DispatchWithin<Command["access"]["permissions"][number]>
    ) => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | WorkspaceTransactionError, R>;
}

export class CommandCoordinator extends Context.Service<
  CommandCoordinator,
  CommandCoordinatorShape
>()("@recount/runtime-server/CommandCoordinator") {
  static readonly layer = Layer.effect(
    CommandCoordinator,
    Effect.gen(function* () {
      const workspaceTransaction = yield* WorkspaceTransaction;
      const logAndApply = yield* makeLogAndApply;

      return CommandCoordinator.of({
        withTransaction: Effect.fn("CommandCoordinator.withTransaction")(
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
