import {
  isSyncCommand,
  makeCommandEnvelope,
  SyncCommand,
} from "@recount/domain/command";
import type {
  ActionCommand,
  ActionCommands,
  WorkspaceCommand,
  CommandEnvelope,
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResultOf,
} from "@recount/domain/command";
import { SyncCommandOperations } from "@recount/domain/command/operations";
import { CommandConflictError, CommandId } from "@recount/kernel";
import { Array, Context, Effect, Layer, Option, Schema } from "effect";

import { FileActionOperations } from "#capabilities/file";
import { ImportActionOperations } from "#capabilities/import";
import { IntegrationActionOperations } from "#capabilities/integration";
import { WorkspaceInvitationActionOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberActionOperations } from "#capabilities/workspace-member";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import { CommandLog } from "./command-log.ts";
import type { WorkspaceActionOperation } from "./workspace-action-operation.ts";

type ActionCommandTag = keyof ActionCommands;

/** One Operation for each Action, under its tag. */
type WorkspaceActionOperationsByTag = {
  readonly [Tag in ActionCommandTag]: WorkspaceActionOperation<
    ActionCommands[Tag]
  >;
};

type DispatchError<Command extends WorkspaceCommand> =
  | CommandRejectionOf<Command>
  | WorkspaceTransactionError
  | CommandConflictError;

/** The Command that stopped its group, with its own failure. No Command of the group applied. */
class GroupNotAppliedError extends Schema.TaggedError<GroupNotAppliedError>()(
  "command/GroupNotAppliedError",
  {
    commandId: CommandId,
    error: Schema.Union([
      ...SyncCommand.members.map(({ rejection }) => rejection),
      CommandConflictError,
    ]),
  }
) {}

interface WorkspaceCommandDispatcherShape {
  /**
   * Runs one Command of either lane in its Workspace transaction and logs it with its result. A
   * replay of a logged envelope returns the stored result and runs nothing again. In production
   * only an Action arrives here, from `workspaceActionRpcHandler`; a push arrives through
   * `dispatchSyncGroup`. A Sync Command given here runs as a group of one, which the test helper
   * `dispatchAsWorkspaceMember` uses.
   */
  readonly dispatch: <Command extends WorkspaceCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) => Effect.Effect<CommandResultOf<Command>, DispatchError<Command>>;
  /**
   * Runs a group of Sync Commands in one Workspace transaction, in order, and returns their
   * results in that order. Each Command is logged or replayed under its own id. The first Command
   * that is rejected or conflicts stops the group and rolls the whole group back.
   */
  readonly dispatchSyncGroup: (
    envelopes: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<SyncCommand>>
  ) => Effect.Effect<
    Array.NonEmptyReadonlyArray<CommandResultOf<SyncCommand>>,
    GroupNotAppliedError | WorkspaceTransactionError
  >;
}

export class WorkspaceCommandDispatcher extends Context.Service<
  WorkspaceCommandDispatcher,
  WorkspaceCommandDispatcherShape
>()("@recount/runtime-server/WorkspaceCommandDispatcher") {
  static readonly layer = Layer.effect(
    WorkspaceCommandDispatcher,
    Effect.gen(function* () {
      const commandLog = yield* CommandLog;
      const syncCommandOperations = yield* SyncCommandOperations;
      const workspaceTransaction = yield* WorkspaceTransaction;

      const actionOperations: WorkspaceActionOperationsByTag = {
        ...(yield* FileActionOperations),
        ...(yield* ImportActionOperations),
        ...(yield* IntegrationActionOperations),
        ...(yield* WorkspaceInvitationActionOperations),
        ...(yield* WorkspaceMemberActionOperations),
      };

      const prepareTagged = <Tag extends ActionCommandTag>(
        tag: Tag,
        command: ActionCommands[Tag]["Type"]
      ) => actionOperations[tag](command);

      // Runs under the Workspace lock, so a concurrent delivery of the same envelope finds the row.
      const logged = Effect.fnUntraced(function* <
        Command extends WorkspaceCommand,
        E,
      >(
        envelope: CommandEnvelopeOf<Command>,
        apply: Effect.Effect<CommandResultOf<Command>, E>
      ) {
        const stored = yield* commandLog.find(envelope);

        if (Option.isSome(stored)) {
          return { result: stored.value, isReplay: true };
        }

        const result = yield* commandLog.append(envelope, yield* apply);

        return { result, isReplay: false };
      });

      // A nested Command gets a new id, so no logged entry can hold it.
      const dispatchNested = (command: SyncCommand) => {
        const envelope = makeCommandEnvelope(command);

        return syncCommandOperations.apply(command).pipe(
          Effect.flatMap((result) => commandLog.append(envelope, result)),
          Effect.asVoid,
          Effect.orDie,
          Effect.withSpan("WorkspaceCommandDispatcher.dispatchNested", {
            attributes: {
              commandTag: command._tag,
              commandId: envelope.commandId,
            },
          })
        );
      };

      const applySyncGroup = (
        envelopes: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<SyncCommand>>
      ) =>
        workspaceTransaction.withTransaction(
          Effect.forEach(
            envelopes,
            (envelope) =>
              logged(
                envelope,
                syncCommandOperations.apply(envelope.command)
              ).pipe(
                Effect.tap(({ isReplay }) =>
                  Effect.annotateCurrentSpan({ isReplay })
                ),
                Effect.mapError(
                  (error) =>
                    new GroupNotAppliedError({
                      commandId: envelope.commandId,
                      error,
                    })
                ),
                Effect.withSpan("WorkspaceCommandDispatcher.applySync", {
                  attributes: {
                    commandTag: envelope.command._tag,
                    commandId: envelope.commandId,
                  },
                })
              ),
            { concurrency: 1 }
          )
        );

      const dispatchAction = Effect.fnUntraced(function* (
        envelope: CommandEnvelope,
        command: ActionCommand
      ) {
        const stored = yield* commandLog.find(envelope);

        if (Option.isSome(stored)) {
          return { result: stored.value, isReplay: true };
        }

        const apply = yield* prepareTagged(command._tag, command);

        // Work after commit, such as mail, logs its failure with these annotations.
        return yield* workspaceTransaction
          .withTransaction(
            logged(envelope, apply({ dispatch: dispatchNested }))
          )
          .pipe(
            Effect.annotateLogs({
              commandTag: command._tag,
              commandId: envelope.commandId,
            })
          );
      });

      const dispatchEither = Effect.fnUntraced(function* (
        envelope: CommandEnvelope
      ) {
        const { command } = envelope;

        if (isSyncCommand(command)) {
          const [applied] = yield* applySyncGroup([
            { commandId: envelope.commandId, command },
          ]).pipe(
            Effect.catchTag("command/GroupNotAppliedError", ({ error }) =>
              Effect.fail(error)
            )
          );

          return applied;
        }

        return yield* dispatchAction(envelope, command);
      });

      const dispatchTraced = Effect.fn("WorkspaceCommandDispatcher.dispatch")(
        function* (envelope: CommandEnvelope) {
          yield* Effect.annotateCurrentSpan({
            commandTag: envelope.command._tag,
            commandId: envelope.commandId,
          });

          const { result, isReplay } = yield* dispatchEither(envelope);

          yield* Effect.annotateCurrentSpan({ isReplay });

          return result;
        }
      );

      function dispatch<Command extends WorkspaceCommand>(
        envelope: CommandEnvelopeOf<Command>
      ): Effect.Effect<CommandResultOf<Command>, DispatchError<Command>>;
      function dispatch(
        envelope: CommandEnvelope
      ): Effect.Effect<unknown, DispatchError<WorkspaceCommand>> {
        return dispatchTraced(envelope);
      }

      const dispatchSyncGroup = Effect.fn(
        "WorkspaceCommandDispatcher.dispatchSyncGroup"
      )(function* (
        envelopes: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<SyncCommand>>
      ) {
        const applied = yield* applySyncGroup(envelopes);

        return Array.map(applied, ({ result }) => result);
      });

      return WorkspaceCommandDispatcher.of({ dispatch, dispatchSyncGroup });
    })
  );
}
