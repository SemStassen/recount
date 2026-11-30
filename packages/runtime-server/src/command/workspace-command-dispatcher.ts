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
import type {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
} from "@recount/kernel";
import type { Array } from "effect";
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
  makeVersionedResponseCodec,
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
  version: Schema.Int,
  result: Schema.NullOr(Schema.Json),
});

const StoredSyncGroupResponse = Schema.Array(StoredSyncResultItem);

const commandCodec = <Command extends WorkspaceCommand>(
  command: Command
): IdempotentResponseCodec<CommandResultOf<Command>> => {
  const schema = workspaceCommandsByTag[command._tag];

  return makeVersionedResponseCodec({
    schema: schema.success,
    version: schema.resultVersion,
    upcast: schema.upcastResult,
  });
};

const syncGroupOperationKey = (
  commands: Array.NonEmptyReadonlyArray<SyncCommand>
) => `sync/push:${commands.map((command) => command._tag).join(",")}`;

const syncGroupCodec: IdempotentResponseCodec<
  ReadonlyArray<SyncGroupResultItem>
> = {
  version: 1,
  encode: (items) =>
    Effect.forEach(
      items,
      ({ tag, result }) => {
        const schema = workspaceCommandsByTag[tag];

        return Effect.succeed({
          tag,
          version: schema.resultVersion,
          result,
        });
      },
      { concurrency: 1 }
    ),
  decode: Effect.fnUntraced(function* (raw) {
    const stored = yield* Schema.decodeUnknownEffect(StoredSyncGroupResponse)(
      raw,
      { onExcessProperty: "ignore" }
    ).pipe(Effect.orDie);

    return yield* Effect.forEach(
      stored,
      Effect.fnUntraced(function* ({ tag, version, result }) {
        const schema = workspaceCommandsByTag[tag];

        if (version === schema.resultVersion) {
          return { tag, result };
        }

        const codec = makeVersionedResponseCodec({
          schema: schema.success,
          version: schema.resultVersion,
          upcast: schema.upcastResult,
        });

        const decoded = yield* codec.decode(result, version);
        const reencoded = yield* codec.encode(decoded);

        return { tag, result: reencoded };
      }),
      { concurrency: 1 }
    );
  }),
};

interface WorkspaceCommandDispatcherShape {
  /**
   * Runs one Command of either lane in its Workspace transaction and stores its idempotent
   * response under the envelope's `idempotencyKey`. A replay returns the stored response and runs
   * nothing again. In production only an Action arrives here, from `workspaceActionRpcHandler`; a
   * push arrives through `dispatchSyncGroup`.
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
        Command extends WorkspaceCommand,
        E,
      >(
        envelope: CommandEnvelopeOf<Command>,
        apply: Effect.Effect<CommandResultOf<Command>, E>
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
        });

        const result = yield* codec.decode(encoded, codec.version);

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

        return yield* workspaceTransaction.withTransaction(
          Effect.gen(function* () {
            const stored = yield* idempotentResponses.find({
              idempotencyKey,
              operation,
              codec: syncGroupCodec,
            });

            if (Option.isSome(stored)) {
              yield* Effect.annotateCurrentSpan({ isReplay: true });

              return stored.value;
            }

            const results = yield* Effect.forEach(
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
              value: results,
            });

            yield* Effect.annotateCurrentSpan({ isReplay: false });

            return results;
          })
        );
      });

      const dispatchAction = Effect.fnUntraced(function* (
        envelope: CommandEnvelope,
        command: ActionCommand
      ) {
        const stored = yield* idempotentResponses.find({
          idempotencyKey: envelope.idempotencyKey,
          operation: command._tag,
          codec: commandCodec(command),
        });

        if (Option.isSome(stored)) {
          return { result: stored.value, isReplay: true };
        }

        const apply = yield* prepareTagged(command._tag, command);

        // Work after commit, such as mail, logs its failure with these annotations.
        return yield* workspaceTransaction
          .withTransaction(
            idempotent(envelope, apply({ dispatch: dispatchNested }))
          )
          .pipe(
            Effect.annotateLogs({
              commandTag: command._tag,
              idempotencyKey: envelope.idempotencyKey,
            })
          );
      });

      const dispatchEither = Effect.fnUntraced(function* (
        envelope: CommandEnvelope
      ) {
        const { command } = envelope;

        if (isSyncCommand(command)) {
          return yield* workspaceTransaction.withTransaction(
            idempotent(
              { idempotencyKey: envelope.idempotencyKey, command },
              syncCommandOperations.apply(command)
            )
          );
        }

        return yield* dispatchAction(envelope, command);
      });

      const dispatchTraced = Effect.fn("WorkspaceCommandDispatcher.dispatch")(
        function* (envelope: CommandEnvelope) {
          yield* Effect.annotateCurrentSpan({
            commandTag: envelope.command._tag,
            idempotencyKey: envelope.idempotencyKey,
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

      return WorkspaceCommandDispatcher.of({ dispatch, dispatchSyncGroup });
    })
  );
}
