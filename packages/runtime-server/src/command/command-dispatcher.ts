import type { ActionCommand, ActionCommands } from "@recount/domain/action";
import { makeCommandEnvelope } from "@recount/domain/command";
import type {
  CatalogueCommand,
  CommandEnvelope,
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResult,
} from "@recount/domain/command";
import { SyncCommand } from "@recount/domain/sync";
import { SyncCommandOperations } from "@recount/domain/sync/operations";
import type { CommandConflictError } from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";

import { FileOperations } from "#capabilities/file";
import { ImportOperations } from "#capabilities/import";
import { IntegrationOperations } from "#capabilities/integration";
import { SupportOperations } from "#capabilities/support";
import { WorkspaceInvitationManagementOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberManagementOperations } from "#capabilities/workspace-member";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import type { ActionOperation } from "./action-operation.ts";
import { CommandLog } from "./command-log.ts";

type ActionCommandTag = keyof ActionCommands;

/** One Operation for each Action, under its tag. */
type ActionHandlers = {
  readonly [Tag in ActionCommandTag]: ActionOperation<ActionCommands[Tag]>;
};

type DispatchError<Command extends CatalogueCommand> =
  | CommandRejectionOf<Command>
  | WorkspaceTransactionError
  | CommandConflictError;

interface CommandDispatcherShape {
  /**
   * Runs a Command of either lane in its Workspace transaction and logs it with its result. A
   * replay of a logged envelope returns the stored result and runs nothing again.
   */
  readonly dispatch: <Command extends CatalogueCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) => Effect.Effect<CommandResult<Command>, DispatchError<Command>>;
}

export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const commandLog = yield* CommandLog;
      const syncCommandOperations = yield* SyncCommandOperations;
      const workspaceTransaction = yield* WorkspaceTransaction;

      const actionHandlers: ActionHandlers = {
        ...(yield* FileOperations),
        ...(yield* ImportOperations),
        ...(yield* IntegrationOperations),
        ...(yield* SupportOperations),
        ...(yield* WorkspaceInvitationManagementOperations),
        ...(yield* WorkspaceMemberManagementOperations),
      };

      const prepareTagged = <Tag extends ActionCommandTag>(
        tag: Tag,
        command: ActionCommands[Tag]["Type"]
      ) => actionHandlers[tag](command);

      // Runs under the Workspace lock, so a concurrent delivery of the same envelope finds the row.
      const logged = Effect.fnUntraced(function* <
        Command extends CatalogueCommand,
        E,
      >(
        envelope: CommandEnvelopeOf<Command>,
        apply: Effect.Effect<CommandResult<Command>, E>
      ) {
        const stored = yield* commandLog.find(envelope);

        if (Option.isSome(stored)) {
          return { result: stored.value, isReplay: true };
        }

        const result = yield* commandLog.append(envelope, yield* apply);

        return { result, isReplay: false };
      });

      function dispatchWithin<Command extends SyncCommand>(
        command: Command
      ): Effect.Effect<CommandResult<Command>>;
      function dispatchWithin(command: SyncCommand): Effect.Effect<unknown> {
        return logged(
          makeCommandEnvelope(command),
          syncCommandOperations.apply(command)
        ).pipe(
          Effect.map(({ result }) => result),
          Effect.orDie
        );
      }

      const dispatchAction = Effect.fnUntraced(function* (
        envelope: CommandEnvelope,
        command: ActionCommand
      ) {
        const stored = yield* commandLog.find(envelope);

        if (Option.isSome(stored)) {
          return { result: stored.value, isReplay: true };
        }

        const apply = yield* prepareTagged(command._tag, command);

        const afterCommitEffects: Array<Effect.Effect<void>> = [];

        const applied = yield* workspaceTransaction.withTransaction(
          logged(
            envelope,
            apply({
              dispatch: dispatchWithin,
              afterCommit: (effect) =>
                Effect.sync(() => {
                  afterCommitEffects.push(effect);
                }),
            })
          )
        );

        if (applied.isReplay) {
          return applied;
        }

        yield* Effect.forEach(
          afterCommitEffects,
          (effect) =>
            effect.pipe(
              Effect.catchCause((cause) =>
                Effect.logError(
                  "Work after a committed Command failed",
                  cause
                ).pipe(Effect.annotateLogs({ commandTag: command._tag }))
              )
            ),
          { concurrency: 1, discard: true }
        );

        return applied;
      });

      const dispatchEither = Effect.fnUntraced(function* (
        envelope: CommandEnvelope
      ) {
        const { command } = envelope;

        if (Schema.is(SyncCommand)(command)) {
          return yield* workspaceTransaction.withTransaction(
            logged(envelope, syncCommandOperations.apply(command))
          );
        }

        return yield* dispatchAction(envelope, command);
      });

      const dispatchLogged = Effect.fn("CommandDispatcher.dispatch")(function* (
        envelope: CommandEnvelope
      ) {
        yield* Effect.annotateCurrentSpan({
          commandTag: envelope.command._tag,
          commandId: envelope.commandId,
        });

        const { result, isReplay } = yield* dispatchEither(envelope);

        yield* Effect.annotateCurrentSpan({ isReplay });

        return result;
      });

      function dispatch<Command extends CatalogueCommand>(
        envelope: CommandEnvelopeOf<Command>
      ): Effect.Effect<CommandResult<Command>, DispatchError<Command>>;
      function dispatch(
        envelope: CommandEnvelope
      ): Effect.Effect<unknown, unknown> {
        return dispatchLogged(envelope);
      }

      return CommandDispatcher.of({ dispatch });
    })
  );
}
