import { SyncCommand, workspaceCommandsByTag } from "@recount/domain/command";
import type {
  ActionCommand,
  ActionCommands,
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResultOf,
  SyncCommandTag,
  WorkspaceCommand,
} from "@recount/domain/command";
import { SyncCommandOperations } from "@recount/domain/command/operations";
import type {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
} from "@recount/kernel";
import type { Array, DateTime } from "effect";
import { Context, Effect, Layer, Option, Result, Schema } from "effect";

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
  readonly dispatchAction: <Command extends ActionCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) => Effect.Effect<CommandResultOf<Command>, DispatchError<Command>>;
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

      const dispatchNested = (command: SyncCommand) =>
        syncCommandOperations.apply(command).pipe(
          Effect.asVoid,
          Effect.orDie,
          Effect.withSpan("WorkspaceCommandDispatcher.dispatchNested", {
            attributes: { commandTag: command._tag },
          })
        );

      const bindAction = <Tag extends ActionCommandTag>(
        tag: Tag,
        command: ActionCommands[Tag]["Type"]
      ) => {
        const operation = actionOperations[tag];

        if (operation.prepare === undefined) {
          return {
            apply: () => operation.apply(command, { dispatch: dispatchNested }),
          };
        }

        return {
          prepare: () => operation.prepare(command),
        };
      };

      const runAction = Effect.fn("WorkspaceCommandDispatcher.dispatchAction")(
        function* ({
          command,
          idempotencyKey,
        }: CommandEnvelopeOf<ActionCommand>) {
          yield* Effect.annotateCurrentSpan({
            commandTag: command._tag,
            idempotencyKey,
          });

          const codec = commandCodec(command);

          const findStored = idempotentResponses.find({
            idempotencyKey,
            operation: command._tag,
            codec,
          });

          const applyOrReplay = (
            apply: () => Effect.Effect<
              CommandResultOf<ActionCommand>,
              CommandRejectionOf<ActionCommand>
            >,
            expiresAt?: DateTime.Utc
          ) =>
            workspaceTransaction
              .withTransaction(
                Effect.gen(function* () {
                  const stored = yield* findStored;

                  if (Option.isSome(stored)) {
                    return { result: stored.value, isReplay: true };
                  }

                  const encoded = yield* idempotentResponses.store({
                    idempotencyKey,
                    operation: command._tag,
                    codec,
                    value: yield* apply(),
                    expiresAt,
                  });

                  return {
                    result: yield* codec.decode(encoded),
                    isReplay: false,
                  };
                })
              )
              .pipe(
                // Work after commit, such as mail, logs its failure with these annotations.
                Effect.annotateLogs({
                  commandTag: command._tag,
                  idempotencyKey,
                })
              );

          const action = bindAction(command._tag, command);

          if (action.prepare === undefined) {
            const { result, isReplay } = yield* applyOrReplay(action.apply);

            yield* Effect.annotateCurrentSpan({ isReplay });

            return result;
          }

          // A replay skips `prepare`, which may read external systems.
          const stored =
            yield* workspaceTransaction.withTransaction(findStored);

          if (Option.isSome(stored)) {
            yield* Effect.annotateCurrentSpan({ isReplay: true });

            return stored.value;
          }

          const prepared = yield* Effect.result(action.prepare());

          if (Result.isFailure(prepared)) {
            const storedMeanwhile =
              yield* workspaceTransaction.withTransaction(findStored);

            if (Option.isSome(storedMeanwhile)) {
              yield* Effect.annotateCurrentSpan({ isReplay: true });

              return storedMeanwhile.value;
            }

            return yield* prepared.failure;
          }

          const { apply, responseExpiresAt } = prepared.success;

          // Another delivery of this envelope may have applied while this one prepared.
          const { result, isReplay } = yield* applyOrReplay(
            () => apply({ dispatch: dispatchNested }),
            responseExpiresAt
          );

          yield* Effect.annotateCurrentSpan({ isReplay });

          return result;
        }
      );

      function dispatchAction<Command extends ActionCommand>(
        envelope: CommandEnvelopeOf<Command>
      ): Effect.Effect<CommandResultOf<Command>, DispatchError<Command>>;
      function dispatchAction(
        envelope: CommandEnvelopeOf<ActionCommand>
      ): Effect.Effect<unknown, DispatchError<ActionCommand>> {
        return runAction(envelope);
      }

      return WorkspaceCommandDispatcher.of({
        dispatchAction,
        dispatchSyncGroup: Effect.fn(
          "WorkspaceCommandDispatcher.dispatchSyncGroup"
        )(function* ({ idempotencyKey, commands }) {
          const operation = syncGroupOperationKey(commands);

          const { results, isReplay } =
            yield* workspaceTransaction.withTransaction(
              Effect.gen(function* () {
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
        }),
      });
    })
  );
}
