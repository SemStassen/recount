import { commandLogTable, Database, workspaceMembersTable } from "@recount/db";
import { SyncCommand, SyncCommandOperations } from "@recount/domain/sync";
import type { SyncCommandRejection } from "@recount/domain/sync";
import {
  AuthorizationError,
  Transaction,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { CommandSchema, WorkspacePermission } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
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
  ) => Effect.Effect<
    CommandReceipt,
    SyncCommandRejection<Command> | AuthorizationError
  >;
  /**
   * Runs a Command that runs other Commands, such as an Import, in one transaction, all or
   * nothing. Its work dispatches only the Sync Commands that the Command's permissions cover.
   */
  readonly withTransaction: <Command extends CommandSchema, A, E, R>(
    command: Command,
    work: (
      dispatch: DispatchWithin<Command["access"]["permissions"][number]>
    ) => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | AuthorizationError, R>;
}

/** Logs and applies each Sync Command, in the Workspace's write order. */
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

      const withWorkspaceTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      const findActiveActor = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: Schema.Struct({ id: WorkspaceMemberId }),
        execute: () =>
          database.drizzle
            .select({ id: workspaceMembersTable.id })
            .from(workspaceMembersTable)
            .where(
              and(
                eq(
                  workspaceMembersTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId),
                eq(workspaceMembersTable.status, "active")
              )
            )
            .execute(),
      });

      // The actor was resolved before the transaction, so an earlier Command may have removed it.
      const requireActiveActor = findActiveActor().pipe(
        Effect.orDie,
        Effect.flatMap(Effect.fromOption(() => new AuthorizationError())),
        Effect.asVoid
      );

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

      const logAndApply = Effect.fn("CommandDispatcher.logAndApply")(function* <
        Command extends SyncCommand,
      >(command: Command) {
        const logEntry = yield* insertLogEntry(command).pipe(Effect.orDie);

        if (Option.isNone(logEntry)) {
          return "Duplicate";
        }

        yield* syncCommandOperations.apply(command);

        return "Applied";
      });

      return CommandDispatcher.of({
        dispatch: (command) =>
          requireActiveActor.pipe(
            Effect.andThen(logAndApply(command)),
            withWorkspaceTransaction,
            Effect.withSpan("CommandDispatcher.dispatch")
          ),
        withTransaction: (_command, work) =>
          withWorkspaceTransaction(
            requireActiveActor.pipe(
              Effect.andThen(
                work((command) => logAndApply(command).pipe(Effect.orDie))
              )
            )
          ),
      });
    })
  );
}

/**
 * Dispatches only the Sync Commands that these permissions cover, so code that holds it and
 * dispatches more does not compile. A rejection is a defect, because the work is all or nothing.
 */
export type DispatchWithin<Permission extends WorkspacePermission> = <
  Command extends PermittedSyncCommand<Permission>,
>(
  command: Command
) => Effect.Effect<CommandReceipt>;

type PermittedSyncCommand<Permission extends WorkspacePermission> = {
  [
    Tag in keyof typeof SyncCommand.cases
  ]: (typeof SyncCommand.cases)[Tag]["access"]["permissions"][number] extends Permission
    ? (typeof SyncCommand.cases)[Tag]["Type"]
    : never;
}[keyof typeof SyncCommand.cases];
