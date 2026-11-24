import { commandLogTable, Database } from "@recount/db";
import {
  SyncCommandEnvelope,
  SyncCommandOperations,
} from "@recount/domain/sync";
import type { SyncCommand, SyncCommandRejection } from "@recount/domain/sync";
import { Transaction, WorkspaceActor } from "@recount/kernel";
import type {
  CommandId,
  CommandSchema,
  WorkspacePermission,
} from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

// `Duplicate` means an earlier push already applied the Command.
type CommandReceipt = "Applied" | "Duplicate";

interface CommandDispatcherShape {
  /**
   * Applies a pushed Command and appends it to the Command Log in one transaction. A Command id
   * that is already in the log does not run again.
   */
  readonly dispatch: <Command extends SyncCommand>(envelope: {
    readonly commandId: CommandId;
    readonly command: Command;
  }) => Effect.Effect<CommandReceipt, SyncCommandRejection<Command>>;
  /**
   * Runs a Command that runs other Commands, such as an Import, in one transaction, all or
   * nothing. Its work dispatches only the Sync Commands that the Command's permissions cover.
   */
  readonly withTransaction: <Command extends CommandSchema, A, E, R>(
    command: Command,
    work: (
      dispatch: DispatchWithin<Command["access"]["permissions"][number]>
    ) => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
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

      // No row when the Command id is already in the log of the Workspace.
      const insertLogEntry = SqlSchema.findOneOption({
        Request: SyncCommandEnvelope,
        Result: Schema.Struct({ seq: Schema.Int }),
        execute: ({ commandId, command }) =>
          database.drizzle
            .insert(commandLogTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: workspaceActor.workspaceMemberId,
              commandId,
              tag: command._tag,
              command,
            })
            .onConflictDoNothing({
              target: [commandLogTable.workspaceId, commandLogTable.commandId],
            })
            .returning({ seq: commandLogTable.seq })
            .execute(),
      });

      const logAndApply = Effect.fn("CommandDispatcher.logAndApply")(function* <
        Command extends SyncCommand,
      >(envelope: {
        readonly commandId: CommandId;
        readonly command: Command;
      }) {
        const logEntry = yield* insertLogEntry(envelope).pipe(Effect.orDie);

        if (Option.isNone(logEntry)) {
          return "Duplicate";
        }

        yield* syncCommandOperations.apply(envelope.command);

        return "Applied";
      });

      return CommandDispatcher.of({
        dispatch: (envelope) =>
          logAndApply(envelope).pipe(
            withWorkspaceTransaction,
            Effect.withSpan("CommandDispatcher.dispatch")
          ),
        withTransaction: (_command, work) =>
          withWorkspaceTransaction(
            // A Command run inside another is delivered here, so its envelope is made here.
            work((command) =>
              logAndApply(SyncCommandEnvelope.make({ command })).pipe(
                Effect.orDie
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
