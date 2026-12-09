import { SyncCommand, workspaceCommandsByTag } from "@recount/domain/command";
import type {
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResultOf,
  ServerOnlyCommand,
  ServerOnlyCommands,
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

import { FileServerOnlyOperations } from "#capabilities/file";
import { ImportServerOnlyOperations } from "#capabilities/import";
import { IntegrationServerOnlyOperations } from "#capabilities/integration";
import { WorkspaceInvitationServerOnlyOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberServerOnlyOperations } from "#capabilities/workspace-member";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import {
  IdempotentResponses,
  makeResponseCodec,
} from "./idempotent-responses.ts";
import type { IdempotentResponseCodec } from "./idempotent-responses.ts";
import type { WorkspaceServerOnlyOperation } from "./workspace-server-only-operation.ts";

type ServerOnlyCommandTag = keyof ServerOnlyCommands;

type WorkspaceServerOnlyOperationsByTag = {
  readonly [Tag in ServerOnlyCommandTag]: WorkspaceServerOnlyOperation<
    ServerOnlyCommands[Tag]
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
  readonly dispatchServerOnly: <Command extends ServerOnlyCommand>(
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

      const serverOnlyOperations: WorkspaceServerOnlyOperationsByTag = {
        ...(yield* FileServerOnlyOperations),
        ...(yield* ImportServerOnlyOperations),
        ...(yield* IntegrationServerOnlyOperations),
        ...(yield* WorkspaceInvitationServerOnlyOperations),
        ...(yield* WorkspaceMemberServerOnlyOperations),
      };

      const dispatchNested = (command: SyncCommand) =>
        syncCommandOperations.apply(command).pipe(
          Effect.asVoid,
          Effect.orDie,
          Effect.withSpan("WorkspaceCommandDispatcher.dispatchNested", {
            attributes: { commandTag: command._tag },
          })
        );

      const bindServerOnlyCommand = <Tag extends ServerOnlyCommandTag>(
        tag: Tag,
        command: ServerOnlyCommands[Tag]["Type"]
      ) => {
        const operation = serverOnlyOperations[tag];

        if (operation.prepare === undefined) {
          return {
            apply: () => operation.apply(command, { dispatch: dispatchNested }),
          };
        }

        return {
          prepare: () => operation.prepare(command),
        };
      };

      const withIdempotentResponse = <A, E>(
        request: {
          readonly idempotencyKey: IdempotencyKey;
          readonly operation: string;
          readonly codec: IdempotentResponseCodec<A>;
          readonly expiresAt?: DateTime.Utc | undefined;
        },
        apply: Effect.Effect<A, E>
      ) =>
        workspaceTransaction
          .withTransaction(
            Effect.gen(function* () {
              const stored = yield* idempotentResponses.find(request);

              if (Option.isSome(stored)) {
                return { value: stored.value, returnedStoredResponse: true };
              }

              const applied = yield* apply;

              const encoded = yield* idempotentResponses.store({
                ...request,
                value: applied,
              });

              const response = yield* request.codec.decode(encoded);

              return { value: response, returnedStoredResponse: false };
            })
          )
          .pipe(
            Effect.flatMap(({ value, returnedStoredResponse }) =>
              Effect.annotateCurrentSpan({ returnedStoredResponse }).pipe(
                Effect.as(value)
              )
            )
          );

      const runServerOnlyCommand = Effect.fn(
        "WorkspaceCommandDispatcher.dispatchServerOnly"
      )(
        function* ({
          command,
          idempotencyKey,
        }: CommandEnvelopeOf<ServerOnlyCommand>) {
          const codec = commandCodec(command);

          const responseRequest = {
            idempotencyKey,
            operation: command._tag,
            codec,
          };

          const findStored = workspaceTransaction
            .withTransaction(idempotentResponses.find(responseRequest))
            .pipe(
              Effect.tap(
                Option.match({
                  onNone: () => Effect.void,
                  onSome: () =>
                    Effect.annotateCurrentSpan({
                      returnedStoredResponse: true,
                    }),
                })
              )
            );

          const applyServerOnlyCommand = (
            apply: Effect.Effect<
              CommandResultOf<ServerOnlyCommand>,
              CommandRejectionOf<ServerOnlyCommand>
            >,
            expiresAt?: DateTime.Utc
          ) =>
            withIdempotentResponse(
              { ...responseRequest, expiresAt },
              apply
            ).pipe(
              // Work after commit, such as mail, logs its failure with these annotations.
              Effect.annotateLogs({ commandTag: command._tag, idempotencyKey })
            );

          const operation = bindServerOnlyCommand(command._tag, command);

          if (operation.prepare === undefined) {
            return yield* applyServerOnlyCommand(
              Effect.suspend(operation.apply)
            );
          }

          const stored = yield* findStored;

          if (Option.isSome(stored)) {
            return stored.value;
          }

          const prepared = yield* Effect.result(operation.prepare());

          if (Result.isFailure(prepared)) {
            const storedMeanwhile = yield* findStored;

            if (Option.isSome(storedMeanwhile)) {
              return storedMeanwhile.value;
            }

            return yield* prepared.failure;
          }

          const { apply, responseExpiresAt } = prepared.success;

          // Another delivery of this envelope may have applied while this one prepared.
          return yield* applyServerOnlyCommand(
            Effect.suspend(() => apply({ dispatch: dispatchNested })),
            responseExpiresAt
          );
        },
        (effect, { command, idempotencyKey }) =>
          Effect.andThen(
            Effect.annotateCurrentSpan({
              commandTag: command._tag,
              idempotencyKey,
            }),
            effect
          )
      );

      function dispatchServerOnly<Command extends ServerOnlyCommand>(
        envelope: CommandEnvelopeOf<Command>
      ): Effect.Effect<CommandResultOf<Command>, DispatchError<Command>>;
      function dispatchServerOnly(
        envelope: CommandEnvelopeOf<ServerOnlyCommand>
      ): Effect.Effect<unknown, DispatchError<ServerOnlyCommand>> {
        return runServerOnlyCommand(envelope);
      }

      return WorkspaceCommandDispatcher.of({
        dispatchServerOnly,
        dispatchSyncGroup: Effect.fn(
          "WorkspaceCommandDispatcher.dispatchSyncGroup"
        )(
          function* ({ idempotencyKey, commands }) {
            const operation = syncGroupOperationKey(commands);

            return yield* withIdempotentResponse(
              { idempotencyKey, operation, codec: syncGroupCodec },
              Effect.forEach(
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
              )
            );
          },
          (effect, { idempotencyKey, commands }) =>
            Effect.andThen(
              Effect.annotateCurrentSpan({
                idempotencyKey,
                commandTags: commands.map((command) => command._tag),
              }),
              effect
            )
        ),
      });
    })
  );
}
