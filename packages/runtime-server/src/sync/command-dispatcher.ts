import { SyncCommand } from "@recount/domain/sync";
import type {
  SyncCommandRejection,
  SyncCommandRejectionByTag,
} from "@recount/domain/sync";
import { SyncCommandOperations } from "@recount/domain/sync/operations";
import { Transaction, WorkspaceActor } from "@recount/kernel";
import type {
  CommandId,
  CommandSchema,
  WorkspaceAccessDeniedError,
  WorkspacePermission,
} from "@recount/kernel";
import {
  CommandLog,
  makeCommandDispatcher,
  WorkspaceActorVerifier,
} from "@recount/sync/server";
import type {
  CommandConflictError,
  CommandReceipt,
} from "@recount/sync/server";
import { Context, Effect, Layer, Schema } from "effect";

const SyncCommandJson = Schema.toCodecJson(SyncCommand);

interface CommandDispatcherShape {
  /**
   * Applies a pushed Sync Command and appends it to the Command Log in one transaction, after
   * re-checking Workspace membership and permissions inside the Workspace's write order.
   */
  readonly dispatch: <Command extends SyncCommand>(envelope: {
    readonly commandId: CommandId;
    readonly command: Command;
  }) => Effect.Effect<
    CommandReceipt,
    | SyncCommandRejection<Command>
    | CommandConflictError
    | WorkspaceAccessDeniedError
  >;
  /**
   * Runs a workflow that dispatches Sync Commands in one transaction, checking the caller's active
   * Workspace membership and permissions inside the lock.
   */
  readonly withTransaction: <
    AccessRejects extends ReadonlyArray<Schema.Top>,
    Rejects extends ReadonlyArray<Schema.Top>,
    Command extends CommandSchema<AccessRejects, Rejects>,
    A,
    E,
    R,
  >(
    command: Command & CommandSchema<AccessRejects, Rejects>,
    work: (
      dispatch: DispatchWithin<Command["access"]["permissions"][number]>
    ) => Effect.Effect<A, E, R>,
    options?: { readonly namespaceUuid?: string }
  ) => Effect.Effect<
    A,
    E | WorkspaceAccessDeniedError | AccessRejects[number]["Type"],
    R
  >;
}

/** Logs and applies each Sync Command in the Workspace's write order. */
export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;
      const commandLog = yield* CommandLog;
      const workspaceActorVerifier = yield* WorkspaceActorVerifier;
      const syncCommandOperations = yield* SyncCommandOperations;

      const engine = makeCommandDispatcher<
        SyncCommand,
        SyncCommandRejectionByTag
      >({
        withWorkspaceTransaction: transaction.withTransaction(
          workspaceActor.workspaceId
        ),
        commandLog,
        workspaceActorVerifier,
        encodeCommand: (command) =>
          Schema.encodeEffect(SyncCommandJson)(command).pipe(Effect.orDie),
        applyCommand: (command) => syncCommandOperations.apply(command),
      });

      return CommandDispatcher.of({
        dispatch: (envelope) => engine.dispatch(envelope),
        withTransaction: (command, work, options) =>
          engine.withTransaction(command, work, options),
      });
    })
  );
}

/** Dispatches only the Sync Commands that these permissions cover. */
export type DispatchWithin<Permission extends WorkspacePermission> = <
  Command extends PermittedSyncCommand<Permission>,
>(
  command: Command,
  stepKey?: string
) => Effect.Effect<
  CommandReceipt,
  SyncCommandRejection<Command> | CommandConflictError
>;

type PermittedSyncCommand<Permission extends WorkspacePermission> = {
  [
    Tag in keyof typeof SyncCommand.cases
  ]: (typeof SyncCommand.cases)[Tag]["access"]["permissions"][number] extends Permission
    ? (typeof SyncCommand.cases)[Tag]["Type"]
    : never;
}[keyof typeof SyncCommand.cases];
