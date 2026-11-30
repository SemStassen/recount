import {
  isSyncCommand,
  SyncCommand,
  workspaceCommandsByTag,
} from "@recount/domain/command";
import type {
  ActionCommand,
  ActionCommands,
  CommandEnvelope,
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResultOf,
  SyncCommandTag,
  WorkspaceCommand,
} from "@recount/domain/command";
import { SyncCommandOperations } from "@recount/domain/command/operations";
import { WorkspaceActor } from "@recount/kernel";
import type {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
} from "@recount/kernel";
import type { Array, DateTime } from "effect";
import { Context, Effect, Layer, Option, Schema } from "effect";

import { FileActionOperations } from "#capabilities/file";
import { ImportActionOperations } from "#capabilities/import";
import { IntegrationActionOperations } from "#capabilities/integration";
import { WorkspaceInvitationActionOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberActionOperations } from "#capabilities/workspace-member";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import {
  IdempotentResponses,
  makeResponseCodec,
} from "./idempotent-responses.ts";
import type { IdempotentResponseCodec } from "./idempotent-responses.ts";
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
  | IdempotencyConflictError
  | IdempotencyExpiredError;

/** The Command that stopped its group, by position, with its own failure. No Command applied. */
class GroupNotAppliedError extends Schema.TaggedError<GroupNotAppliedError>()(
  "command/GroupNotAppliedError",
  {
    index: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
    error: Schema.Union(SyncCommand.members.map(({ rejection }) => rejection)),
  }
) {}

interface SyncGroupResultItem {
  readonly tag: SyncCommandTag;
  readonly result: Schema.Json | null;
}

const StoredSyncResultItem = Schema.Struct({
  tag: Schema.Literals(SyncCommand.members.map((command) => command.tag)),
  result: Schema.NullOr(Schema.Json),
});

const StoredSyncGroupResponse = Schema.Array(StoredSyncResultItem);

const commandCodec = <Command extends WorkspaceCommand>(
  command: Command
): IdempotentResponseCodec<CommandResultOf<Command>> =>
  makeResponseCodec(workspaceCommandsByTag[command._tag].success);

const syncGroupOperationKey = (
  commands: Array.NonEmptyReadonlyArray<SyncCommand>
) => `sync/push:${commands.map((command) => command._tag).join(",")}`;

const syncGroupCodec: IdempotentResponseCodec<
  ReadonlyArray<SyncGroupResultItem>
> = makeResponseCodec(StoredSyncGroupResponse);

interface WorkspaceCommandDispatcherShape {
  /**
   * Runs one Command of either lane in its Workspace transaction and stores its idempotent
   * response under the envelope's `idempotencyKey`. A replay returns the stored response and runs
   * nothing again. A Sync Command delegates to `dispatchSyncGroup` so both paths share one stored
   * format.
   */
  readonly dispatch: <Command extends WorkspaceCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) => Effect.Effect<CommandResultOf<Command>, DispatchError<Command>>;
  /**
   * Runs a group of Sync Commands in one Workspace transaction, in order, under one client-generated
   * `idempotencyKey`. A replay returns the stored encoded results without running the group again.
   * The first rejected Command stops the group and rolls the whole transaction back.
   */
  readonly dispatchSyncGroup: (request: {
    readonly idempotencyKey: IdempotencyKey;
    readonly commands: Array.NonEmptyReadonlyArray<SyncCommand>;
  }) => Effect.Effect<
    ReadonlyArray<SyncGroupResultItem>,
    | GroupNotAppliedError
    | WorkspaceTransactionError
    | IdempotencyConflictError
    | IdempotencyExpiredError
  >;
}

export class WorkspaceCommandDispatcher extends Context.Service<
  WorkspaceCommandDispatcher,
  WorkspaceCommandDispatcherShape
>()("@recount/runtime-server/WorkspaceCommandDispatcher") {
  static readonly layer = Layer.effect(
    WorkspaceCommandDispatcher,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const idempotentResponses = yield* IdempotentResponses;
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

      const idempotent = Effect.fnUntraced(function* <
        Command extends ActionCommand,
        E,
      >(
        envelope: CommandEnvelopeOf<Command>,
        apply: Effect.Effect<CommandResultOf<Command>, E>,
        responseExpiresAt: DateTime.Utc | undefined
      ) {
        const codec = commandCodec(envelope.command);

        const stored = yield* idempotentResponses.find({
          idempotencyKey: envelope.idempotencyKey,
          operation: envelope.command._tag,
          codec,
        });

        if (Option.isSome(stored)) {
          return { result: stored.value, isReplay: true };
        }

        const applied = yield* apply;

        const encoded = yield* idempotentResponses.store({
          idempotencyKey: envelope.idempotencyKey,
          operation: envelope.command._tag,
          codec,
          value: applied,
          expiresAt: responseExpiresAt,
        });

        const result = yield* codec.decode(encoded);

        return { result, isReplay: false };
      });

      const dispatchNested = (command: SyncCommand) =>
        syncCommandOperations.apply(command).pipe(
          Effect.asVoid,
          Effect.orDie,
          Effect.withSpan("WorkspaceCommandDispatcher.dispatchNested", {
            attributes: { commandTag: command._tag },
          })
        );

      const dispatchSyncGroup = Effect.fn(
        "WorkspaceCommandDispatcher.dispatchSyncGroup"
      )(function* ({
        idempotencyKey,
        commands,
      }: {
        readonly idempotencyKey: IdempotencyKey;
        readonly commands: Array.NonEmptyReadonlyArray<SyncCommand>;
      }) {
        const operation = syncGroupOperationKey(commands);

        const { results, isReplay } =
          yield* workspaceTransaction.withTransaction(
            Effect.gen(function* () {
              yield* Effect.forEach(
                commands,
                (command, index) =>
                  workspaceCommandsByTag[command._tag].access
                    .authorize(workspaceActor)
                    .pipe(
                      Effect.mapError(
                        (error) => new GroupNotAppliedError({ index, error })
                      )
                    ),
                { concurrency: 1 }
              );

              const stored = yield* idempotentResponses.find({
                idempotencyKey,
                operation,
                codec: syncGroupCodec,
              });

              if (Option.isSome(stored)) {
                return { results: stored.value, isReplay: true };
              }

              const applied = yield* Effect.forEach(
                commands,
                (command, index) =>
                  syncCommandOperations.apply(command).pipe(
                    Effect.flatMap((result) =>
                      commandCodec(command)
                        .encode(result)
                        .pipe(
                          Effect.map((encoded) => ({
                            tag: command._tag,
                            result: encoded,
                          }))
                        )
                    ),
                    Effect.mapError(
                      (error) => new GroupNotAppliedError({ index, error })
                    ),
                    Effect.withSpan("WorkspaceCommandDispatcher.applySync", {
                      attributes: { commandTag: command._tag },
                    })
                  ),
                { concurrency: 1 }
              );

              yield* idempotentResponses.store({
                idempotencyKey,
                operation,
                codec: syncGroupCodec,
                value: applied,
              });

              return { results: applied, isReplay: false };
            })
          );

        yield* Effect.annotateCurrentSpan({ isReplay });

        return results;
      });

      const dispatchAction = Effect.fnUntraced(function* (
        envelope: CommandEnvelopeOf<ActionCommand>
      ) {
        const { command } = envelope;

        yield* workspaceCommandsByTag[command._tag].access.authorize(
          workspaceActor
        );

        if (yield* idempotentResponses.hasKey(envelope.idempotencyKey)) {
          const stored = yield* workspaceTransaction.withTransaction(
            idempotentResponses.find({
              idempotencyKey: envelope.idempotencyKey,
              operation: command._tag,
              codec: commandCodec(command),
            })
          );

          if (Option.isSome(stored)) {
            yield* Effect.annotateCurrentSpan({ isReplay: true });

            return stored.value;
          }
        }

        const { apply, responseExpiresAt } = yield* prepareTagged(
          command._tag,
          command
        );

        // Work after commit, such as mail, logs its failure with these annotations.
        const { result, isReplay } = yield* workspaceTransaction
          .withTransaction(
            idempotent(
              envelope,
              apply({ dispatch: dispatchNested }),
              responseExpiresAt
            )
          )
          .pipe(
            Effect.annotateLogs({
              commandTag: command._tag,
              idempotencyKey: envelope.idempotencyKey,
            })
          );

        yield* Effect.annotateCurrentSpan({ isReplay });

        return result;
      });

      const dispatchEither = Effect.fnUntraced(function* (
        envelope: CommandEnvelope
      ) {
        const { command } = envelope;

        if (isSyncCommand(command)) {
          const items = yield* dispatchSyncGroup({
            idempotencyKey: envelope.idempotencyKey,
            commands: [command],
          }).pipe(
            Effect.catchTag("command/GroupNotAppliedError", ({ error }) =>
              Effect.fail(error)
            )
          );

          const [first] = items;

          if (first === undefined) {
            return yield* Effect.die(
              new Error("Sync group returned no result for a single Command.")
            );
          }

          return yield* commandCodec(command).decode(first.result);
        }

        return yield* dispatchAction({
          idempotencyKey: envelope.idempotencyKey,
          command,
        });
      });

      const dispatchTraced = Effect.fn("WorkspaceCommandDispatcher.dispatch")(
        function* (envelope: CommandEnvelope) {
          yield* Effect.annotateCurrentSpan({
            commandTag: envelope.command._tag,
            idempotencyKey: envelope.idempotencyKey,
          });

          return yield* dispatchEither(envelope);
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

      return WorkspaceCommandDispatcher.of({ dispatch, dispatchSyncGroup });
    })
  );
}
