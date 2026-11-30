import {
  isDeclaredSyncCommandRejection,
  workspaceCommandsByTag,
} from "@recount/domain/command";
import type {
  CommandRejectionOf,
  CommandResultOf,
  SyncCommand,
} from "@recount/domain/command";
import { generateUuid, IdempotencyKey } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { UnknownRejection } from "@recount/protocol/rpc/sync";
import { workspaceHeaders } from "@recount/protocol/workspace";
import {
  Array,
  Context,
  Effect,
  Layer,
  Predicate,
  Schema,
  Semaphore,
} from "effect";
import type { Cause } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { deliverUntilKnown, pushTimeout } from "./command-delivery.ts";
import { CommandRpcClient } from "./command-rpc-client.ts";
import type { SyncPushFailure } from "./command-rpc-client.ts";

export type PushCommandFailure<Command extends SyncCommand> =
  | CommandRejectionOf<Command>
  | UnknownRejection
  | SyncPushFailure
  | Cause.TimeoutError;

/** The result of each Command of a group, at the Command's position. */
export type SyncCommandResults<
  Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
> = {
  readonly [Index in keyof Commands]: CommandResultOf<Commands[Index]>;
};

const decodeCommandResult = (
  command: SyncCommand,
  raw: Schema.Json | null
): Effect.Effect<unknown> =>
  Schema.decodeEffect(
    Schema.toCodecJson(workspaceCommandsByTag[command._tag].success)
  )(raw, { onExcessProperty: "ignore" }).pipe(Effect.orDie);

interface CommandOutboxShape {
  /**
   * Pushes the Commands as one group under one client-generated `idempotencyKey`, after the
   * earlier groups of their Workspace, and answers with the result of each Command. The group
   * applies all or none, and fails with the failure of the Command that stopped it. A push whose
   * outcome is unknown or whose Workspace was busy goes again with the same key before the next
   * group of that Workspace goes.
   */
  readonly push: <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    workspaceId: WorkspaceId,
    commands: Commands
  ) => Effect.Effect<
    SyncCommandResults<Commands>,
    PushCommandFailure<Commands[number]>
  >;
}

/** An in-memory queue, so a reload or crash loses every push that has no outcome yet. */
export class CommandOutbox extends Context.Service<
  CommandOutbox,
  CommandOutboxShape
>()("@recount/app-ui/CommandOutbox") {
  static readonly layer = Layer.effect(
    CommandOutbox,
    Effect.gen(function* () {
      const commandRpcClient = yield* CommandRpcClient;
      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      const workspaceLocks = new Map<WorkspaceId, Semaphore.Semaphore>();

      const lockForWorkspace = (
        workspaceId: WorkspaceId
      ): Semaphore.Semaphore => {
        const existing = workspaceLocks.get(workspaceId);

        if (existing !== undefined) {
          return existing;
        }

        const created = Semaphore.makeUnsafe(1);
        workspaceLocks.set(workspaceId, created);

        return created;
      };

      const deliverOnce = Effect.fnUntraced(function* <
        Command extends SyncCommand,
      >(
        workspaceId: WorkspaceId,
        idempotencyKey: IdempotencyKey,
        commands: Array.NonEmptyReadonlyArray<Command>
      ): Effect.fn.Return<ReadonlyArray<unknown>, PushCommandFailure<Command>> {
        const outcome = yield* commandRpcClient.push(
          { idempotencyKey, commands },
          { headers: workspaceHeaders(workspaceId) }
        );

        if (Predicate.isTagged(outcome, "Rejected")) {
          const stoppedCommand = commands[outcome.index];

          if (stoppedCommand === undefined) {
            return yield* Effect.die(
              new Error("Sync push rejected an index outside the pushed group.")
            );
          }

          const { error } = outcome;

          // A newer server may add a rejection to this Command that the client knows only from others.
          if (
            Schema.is(UnknownRejection)(error) ||
            isDeclaredSyncCommandRejection(stoppedCommand, error)
          ) {
            return yield* error;
          }

          return yield* new UnknownRejection({ tag: outcome.error._tag });
        }

        const paired = Array.zip(commands, outcome.results);

        if (
          outcome.results.length !== commands.length ||
          paired.some(
            ([command, item]) => !Predicate.isTagged(command, item.tag)
          )
        ) {
          return yield* Effect.die(
            new Error("Sync push response did not match the pushed Commands.")
          );
        }

        return yield* Effect.forEach(
          paired,
          ([command, item]) => decodeCommandResult(command, item.result),
          { concurrency: 1 }
        );
      });

      const pushGroup = Effect.fn("CommandOutbox.push")(function* <
        Command extends SyncCommand,
      >(
        workspaceId: WorkspaceId,
        commands: Array.NonEmptyReadonlyArray<Command>
      ): Effect.fn.Return<ReadonlyArray<unknown>, PushCommandFailure<Command>> {
        const idempotencyKey = IdempotencyKey.make(generateUuid());
        const lock = lockForWorkspace(workspaceId);

        return yield* lock.withPermits(1)(
          deliverUntilKnown(
            deliverOnce(workspaceId, idempotencyKey, commands),
            {
              timeout: pushTimeout,
              atomRegistry,
            }
          ).pipe(
            Effect.tapDefect((defect) =>
              Effect.logError("Command push failed unexpectedly", defect).pipe(
                Effect.annotateLogs({
                  idempotencyKey,
                  commandTags: commands.map((command) => command._tag),
                })
              )
            )
          )
        );
      });

      function push<Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
        workspaceId: WorkspaceId,
        commands: Commands
      ): Effect.Effect<
        SyncCommandResults<Commands>,
        PushCommandFailure<Commands[number]>
      >;
      function push(
        workspaceId: WorkspaceId,
        commands: Array.NonEmptyReadonlyArray<SyncCommand>
      ): Effect.Effect<unknown, PushCommandFailure<SyncCommand>> {
        return pushGroup(workspaceId, commands);
      }

      return CommandOutbox.of({ push });
    })
  );
}
