import { commandLogTable, Database } from "@recount/db";
import { SyncCommand, SyncCommandOperations } from "@recount/domain/sync";
import type { SyncCommandRejection } from "@recount/domain/sync";
import { Transaction, WorkspaceActor } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

// `Duplicate` means an earlier push already applied the Command.
type CommandReceipt = "Applied" | "Duplicate";

interface CommandDispatcherShape {
  /**
   * Applies a Command and appends it to the Command Log in one transaction. A Command that is
   * already in the log does not run again.
   */
  readonly dispatch: <Command extends SyncCommand>(
    command: Command
  ) => Effect.Effect<CommandReceipt, SyncCommandRejection<Command>>;
  /**
   * The dispatch for a Command that runs other Commands, such as an Import. It accepts only the
   * Sync Commands that the Command's own permissions cover.
   */
  readonly within: <
    Command extends {
      readonly access: {
        readonly permissions: ReadonlyArray<WorkspacePermission>;
      };
    },
  >(
    command: Command
  ) => DispatchWithin<Command["access"]["permissions"][number]>;
  /**
   * Runs work that dispatches several Commands in one transaction, all or nothing. It takes the
   * Workspace's write order before the work takes any row lock, so it cannot deadlock with a
   * push that holds the write order and waits for one of those rows.
   */
  readonly runInCommandOrder: <A, E, R>(
    work: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
}

/** The only writer of Workspace data: it orders, logs and applies each Sync Command. */
export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;
      const syncCommandOperations = yield* SyncCommandOperations;

      // Holds the write order of the Workspace until the transaction ends, so its Commands commit
      // one at a time and `seq` increases in commit order.
      const acquireCommandOrder = database.drizzle
        .execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`command-log:${workspaceActor.workspaceId}`}, 0))`
        )
        .pipe(Effect.asVoid, Effect.orDie);

      // No row when the Command id is already in the log of the Workspace.
      const insertLogEntry = SqlSchema.findOneOption({
        Request: SyncCommand,
        Result: Schema.Struct({ seq: Schema.Int }),
        execute: (command) =>
          database.drizzle
            .insert(commandLogTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: workspaceActor.workspaceMemberId,
              commandId: command.commandId,
              tag: command._tag,
              input: command.input,
            })
            .onConflictDoNothing({
              target: [commandLogTable.workspaceId, commandLogTable.commandId],
            })
            .returning({ seq: commandLogTable.seq })
            .execute(),
      });

      const dispatch = Effect.fn("CommandDispatcher.dispatch")(function* <
        Command extends SyncCommand,
      >(command: Command) {
        yield* acquireCommandOrder;

        const logEntry = yield* insertLogEntry(command).pipe(Effect.orDie);

        if (Option.isNone(logEntry)) {
          return "Duplicate";
        }

        yield* syncCommandOperations.apply(command);

        return "Applied";
      }, transaction.run);

      return CommandDispatcher.of({
        runInCommandOrder: (work) =>
          transaction.run(acquireCommandOrder.pipe(Effect.andThen(work))),
        dispatch,
        within: () => dispatch,
      });
    })
  );
}

/**
 * Dispatches only the Sync Commands that these permissions cover, so code that holds it and
 * dispatches more does not compile.
 */
export type DispatchWithin<Permission extends WorkspacePermission> = <
  Command extends PermittedSyncCommand<Permission>,
>(
  command: Command
) => Effect.Effect<CommandReceipt, SyncCommandRejection<Command>>;

type PermittedSyncCommand<Permission extends WorkspacePermission> = {
  [
    Tag in keyof typeof SyncCommand.cases
  ]: (typeof SyncCommand.cases)[Tag]["access"]["permissions"][number] extends Permission
    ? (typeof SyncCommand.cases)[Tag]["Type"]
    : never;
}[keyof typeof SyncCommand.cases];
