import {
  CommandId,
  generateUuid,
  VerifiedWorkspaceActor,
} from "@recount/kernel";
import type {
  CommandSchema,
  WorkspaceAccessDeniedError,
  WorkspaceActorShape,
} from "@recount/kernel";
import { Array, Effect, Option, Predicate, Schema } from "effect";

import { deterministicCommandId } from "#contract/index.ts";

import type { CommandLog } from "./command-log.ts";
import type { WorkspaceActorVerifier } from "./workspace-actor-verifier.ts";

export type CommandReceipt = "Applied" | "Duplicate";

export class CommandConflictError extends Schema.TaggedError<CommandConflictError>()(
  "sync/CommandConflictError",
  { commandId: CommandId }
) {}

interface JsonObject {
  readonly [key: string]: Schema.Json;
}

const isJsonArray = (value: Schema.Json): value is ReadonlyArray<Schema.Json> =>
  Array.isArray(value);

const isJsonObject = (value: Schema.Json): value is JsonObject =>
  Predicate.isObject(value) && !Array.isArray(value);

// PostgreSQL `jsonb` reorders object keys, so replay comparison checks structural JSON equality.
export const isSameJson = (left: Schema.Json, right: Schema.Json): boolean => {
  if (Object.is(left, right)) {
    return true;
  }

  if (isJsonArray(left) && isJsonArray(right)) {
    return (
      left.length === right.length &&
      left.every(
        (item, index) =>
          index < right.length && isSameJson(item, right[index] ?? null)
      )
    );
  }

  if (!isJsonObject(left) || !isJsonObject(right)) {
    return false;
  }

  const leftEntries = Object.entries(left);
  const rightEntries = Object.entries(right);

  if (leftEntries.length !== rightEntries.length) {
    return false;
  }

  return leftEntries.every(
    ([key, value]) =>
      Object.hasOwn(right, key) && isSameJson(value, right[key] ?? null)
  );
};

interface SyncDispatcherOptions<
  SyncCommandUnion extends { readonly _tag: string },
  RejectionOf extends Record<SyncCommandUnion["_tag"], unknown>,
> {
  readonly withWorkspaceTransaction: <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
  readonly commandLog: CommandLog["Service"];
  readonly workspaceActorVerifier: WorkspaceActorVerifier["Service"];
  readonly encodeCommand: (
    command: SyncCommandUnion
  ) => Effect.Effect<Schema.Json>;
  readonly applyCommand: <Command extends SyncCommandUnion>(
    command: Command,
    actor: WorkspaceActorShape
  ) => Effect.Effect<unknown, RejectionOf[Command["_tag"]]>;
}

const resolveNestedCommandId = (
  namespaceUuid: string | undefined,
  stepKey: string | undefined
): CommandId => {
  if (namespaceUuid === undefined || stepKey === undefined) {
    return CommandId.make(generateUuid());
  }

  return deterministicCommandId(namespaceUuid, stepKey);
};

export const makeCommandDispatcher = <
  SyncCommandUnion extends { readonly _tag: string },
  RejectionOf extends Record<SyncCommandUnion["_tag"], unknown>,
>({
  withWorkspaceTransaction,
  commandLog,
  workspaceActorVerifier,
  encodeCommand,
  applyCommand,
}: SyncDispatcherOptions<SyncCommandUnion, RejectionOf>) => {
  const logAndApply = Effect.fn("CommandDispatcher.logAndApply")(function* <
    Command extends SyncCommandUnion,
  >(
    envelope: {
      readonly commandId: CommandId;
      readonly command: Command;
    },
    actor: WorkspaceActorShape
  ): Effect.fn.Return<
    CommandReceipt,
    RejectionOf[Command["_tag"]] | CommandConflictError
  > {
    const encodedCommand = yield* encodeCommand(envelope.command);

    const inserted = yield* commandLog.append({
      commandId: envelope.commandId,
      workspaceMemberId: actor.workspaceMemberId,
      tag: envelope.command._tag,
      command: encodedCommand,
    });

    if (!inserted) {
      const maybeLogged = yield* commandLog.find(envelope.commandId);

      if (Option.isNone(maybeLogged)) {
        return yield* Effect.die(
          new Error(
            `Command ${envelope.commandId} conflicted on insert without a stored row.`
          )
        );
      }

      const logged = maybeLogged.value;

      const isMatchingReplay =
        logged.workspaceMemberId === actor.workspaceMemberId &&
        logged.tag === envelope.command._tag &&
        isSameJson(logged.command, encodedCommand);

      if (!isMatchingReplay) {
        return yield* new CommandConflictError({
          commandId: envelope.commandId,
        });
      }

      return "Duplicate";
    }

    yield* applyCommand(envelope.command, actor);

    return "Applied";
  });

  const dispatch = Effect.fn("CommandDispatcher.dispatch")(function* <
    Command extends SyncCommandUnion,
  >(envelope: {
    readonly commandId: CommandId;
    readonly command: Command;
  }): Effect.fn.Return<
    CommandReceipt,
    | RejectionOf[Command["_tag"]]
    | CommandConflictError
    | WorkspaceAccessDeniedError
  > {
    const actor = yield* workspaceActorVerifier.verifyActiveActor;

    return yield* Effect.provideService(
      logAndApply(envelope, actor),
      VerifiedWorkspaceActor,
      Option.some(actor)
    );
  }, withWorkspaceTransaction);

  const withTransaction = <
    AccessRejects extends ReadonlyArray<Schema.Top>,
    Rejects extends ReadonlyArray<Schema.Top>,
    A,
    E,
    R,
  >(
    command: CommandSchema<AccessRejects, Rejects>,
    work: (
      nestedDispatch: <Nested extends SyncCommandUnion>(
        nestedCommand: Nested,
        stepKey?: string
      ) => Effect.Effect<
        CommandReceipt,
        RejectionOf[Nested["_tag"]] | CommandConflictError
      >
    ) => Effect.Effect<A, E, R>,
    options?: { readonly namespaceUuid?: string }
  ): Effect.Effect<
    A,
    E | WorkspaceAccessDeniedError | AccessRejects[number]["Type"],
    R
  > =>
    withWorkspaceTransaction(
      Effect.gen(function* () {
        const actor = yield* workspaceActorVerifier.verifyActiveActor;

        yield* command.access.authorize(actor);

        return yield* Effect.provideService(
          work((nestedCommand, stepKey) => {
            const commandId = resolveNestedCommandId(
              options?.namespaceUuid,
              stepKey
            );

            return logAndApply({ commandId, command: nestedCommand }, actor);
          }),
          VerifiedWorkspaceActor,
          Option.some(actor)
        );
      })
    );

  return { dispatch, withTransaction };
};
