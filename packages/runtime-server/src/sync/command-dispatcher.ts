import { SyncCommand } from "@recount/domain/sync";
import type {
  SyncCommandEnvelope,
  SyncCommandRejection,
} from "@recount/domain/sync";
import { SyncCommandOperations } from "@recount/domain/sync/operations";
import { CommandId, generateUuid, WorkspaceActor } from "@recount/kernel";
import type { CommandSchema, WorkspacePermission } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import { CommandLog } from "./command-log.pg.ts";
import { WorkspaceTransaction } from "./workspace-transaction.ts";
import type { WorkspaceTransactionError } from "./workspace-transaction.ts";

type CommandReceipt = "Applied" | "Duplicate" | "Conflict";

const SyncCommandJson = Schema.toCodecJson(SyncCommand);

interface CommandDispatcherShape {
  /** Applies a pushed Sync Command and appends it to the Command Log in one locked transaction. */
  readonly dispatch: <Command extends SyncCommand>(
    envelope: SyncCommandEnvelope & { readonly command: Command }
  ) => Effect.Effect<
    CommandReceipt,
    SyncCommandRejection<Command> | WorkspaceTransactionError
  >;
}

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
  readonly withTransaction: <
    AccessRejects extends ReadonlyArray<Schema.Top>,
    Rejects extends ReadonlyArray<Schema.Top>,
    A,
    E,
    R,
  >(
    command: CommandSchema<AccessRejects, Rejects>,
    work: (
      dispatch: DispatchWithin<
        CommandSchema<AccessRejects, Rejects>["access"]["permissions"][number]
      >
    ) => Effect.Effect<A, E, R>
  ) => Effect.Effect<
    A,
    E | AccessRejects[number]["Type"] | WorkspaceTransactionError,
    R
  >;
}

const makeLogAndApply = Effect.gen(function* () {
  const workspaceActor = yield* WorkspaceActor;
  const commandLog = yield* CommandLog;
  const syncCommandOperations = yield* SyncCommandOperations;

  return Effect.fn("CommandDispatcher.logAndApply")(function* <
    Command extends SyncCommand,
  >(
    envelope: SyncCommandEnvelope & { readonly command: Command }
  ): Effect.fn.Return<CommandReceipt, SyncCommandRejection<Command>> {
    const encodedCommand = yield* Schema.encodeEffect(SyncCommandJson)(
      envelope.command
    ).pipe(Effect.orDie);

    const status = yield* commandLog.append({
      commandId: envelope.commandId,
      workspaceMemberId: workspaceActor.workspaceMemberId,
      tag: envelope.command._tag,
      command: encodedCommand,
    });

    if (status === "conflict") {
      return "Conflict";
    }

    if (status === "duplicate") {
      return "Duplicate";
    }

    yield* syncCommandOperations.apply(envelope.command);

    return "Applied";
  });
});

/** Pushes single Sync Commands into the Command Log. Used only by `sync/push` and test harnesses. */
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
        dispatch: (envelope) => workspaceTransaction.run(logAndApply(envelope)),
      });
    })
  );
}

/** Dispatches nested Sync Commands inside a coordinator's locked Workspace transaction. */
export class NestedCommandDispatcher extends Context.Service<
  NestedCommandDispatcher,
  NestedCommandDispatcherShape
>()("@recount/runtime-server/NestedCommandDispatcher") {
  static readonly layer = Layer.effect(
    NestedCommandDispatcher,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceTransaction = yield* WorkspaceTransaction;
      const logAndApply = yield* makeLogAndApply;

      return NestedCommandDispatcher.of({
        withTransaction: (command, work) =>
          workspaceTransaction.run(
            command.access.authorize(workspaceActor).pipe(
              Effect.andThen(
                work((nestedCommand) =>
                  logAndApply({
                    commandId: CommandId.make(generateUuid()),
                    command: nestedCommand,
                  }).pipe(
                    Effect.flatMap((receipt) =>
                      receipt === "Conflict"
                        ? Effect.die(
                            new Error("Generated nested CommandId conflicted.")
                          )
                        : Effect.void
                    ),
                    Effect.orDie
                  )
                )
              )
            )
          ),
      });
    })
  );
}
