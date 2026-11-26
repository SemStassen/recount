import { makeCommandEnvelope } from "@recount/domain/command";
import type {
  CommandEnvelopeOf,
  CommandRejectionOf,
} from "@recount/domain/command";
import { isDeclaredSyncCommandRejection } from "@recount/domain/sync";
import type { SyncCommand } from "@recount/domain/sync";
import { CommandConflictError } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import type { AppRpcs } from "@recount/protocol/rpc";
import {
  CommandOutcome,
  maxSyncPushBatchSize,
  UnknownRejection,
} from "@recount/protocol/rpc/sync";
import {
  Array,
  Context,
  Duration,
  Effect,
  Layer,
  Schema,
  Semaphore,
} from "effect";
import type { Cause } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { workspaceHeaders } from "#atoms/workspace-rpc.ts";
import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { isRetryableCommandFailure } from "./is-retryable-command-failure.ts";
import { retryUnlessDesktopOutdated } from "./retry-unless-desktop-outdated.ts";

type SyncPushTransportFailure =
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof AppRpcs>, "sync/push">>
  | RpcClientError.RpcClientError;

export type PushCommandFailure<Command extends SyncCommand> =
  | CommandRejectionOf<Command>
  | UnknownRejection
  | CommandConflictError
  | SyncPushTransportFailure
  | Cause.TimeoutError;

const pushTimeout = Duration.seconds(10);

interface CommandOutboxShape {
  /**
   * Pushes Commands in order, after the earlier Commands of their Workspace, and fails with the
   * error of the first rejected Command. The server applies each Command on its own, so the
   * others still apply. A push whose outcome is unknown or whose Workspace was busy goes again
   * with the same Commands before the next Commands of that Workspace go.
   */
  readonly push: <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    workspaceId: WorkspaceId,
    commands: Commands
  ) => Effect.Effect<void, PushCommandFailure<Commands[number]>>;
}

export class CommandOutbox extends Context.Service<
  CommandOutbox,
  CommandOutboxShape
>()("@recount/app-ui/CommandOutbox") {
  static readonly layer = Layer.effect(
    CommandOutbox,
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;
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
        batch: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<Command>>
      ): Effect.fn.Return<void, PushCommandFailure<Command>> {
        const outcomes = yield* appRpcClient(
          "sync/push",
          { commands: batch },
          { headers: workspaceHeaders(workspaceId) }
        );

        const paired = Array.zip(batch, outcomes);

        if (
          outcomes.length !== batch.length ||
          paired.some(
            ([envelope, outcome]) => outcome.commandId !== envelope.commandId
          )
        ) {
          return yield* Effect.die(
            new Error("Sync push response did not match pushed Command ids.")
          );
        }

        for (const [{ command }, outcome] of paired) {
          if (CommandOutcome.isAnyOf(["Applied"])(outcome)) {
            continue;
          }

          if (CommandOutcome.isAnyOf(["Conflict"])(outcome)) {
            return yield* new CommandConflictError({
              commandId: outcome.commandId,
            });
          }

          if (Schema.is(UnknownRejection)(outcome.error)) {
            return yield* outcome.error;
          }

          if (!isDeclaredSyncCommandRejection(command, outcome.error)) {
            return yield* new UnknownRejection({ tag: outcome.error._tag });
          }

          const rejection: Effect.Effect<
            never,
            CommandRejectionOf<Command>
          > = Effect.fail(outcome.error);

          return yield* rejection;
        }

        return yield* Effect.void;
      });

      const deliverBatchUntilKnown = <Command extends SyncCommand>(
        workspaceId: WorkspaceId,
        batch: Array.NonEmptyReadonlyArray<CommandEnvelopeOf<Command>>
      ): Effect.Effect<void, PushCommandFailure<Command>> =>
        retryUnlessDesktopOutdated(
          deliverOnce(workspaceId, batch).pipe(Effect.timeout(pushTimeout)),
          { isRetryable: isRetryableCommandFailure, atomRegistry }
        );

      return CommandOutbox.of({
        push: Effect.fn("CommandOutbox.push")(function* <
          Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
        >(
          workspaceId: WorkspaceId,
          commands: Commands
        ): Effect.fn.Return<void, PushCommandFailure<Commands[number]>> {
          const envelopes = Array.map(commands, makeCommandEnvelope);

          const batches = Array.chunksOf(envelopes, maxSyncPushBatchSize);
          const lock = lockForWorkspace(workspaceId);

          yield* lock.withPermits(1)(
            Effect.forEach(
              batches,
              (batch) => deliverBatchUntilKnown(workspaceId, batch),
              { concurrency: 1, discard: true }
            ).pipe(
              Effect.tapDefect((defect) =>
                Effect.logError(
                  "Command push failed unexpectedly",
                  defect
                ).pipe(
                  Effect.annotateLogs({
                    commandTags: envelopes.map(({ command }) => command._tag),
                    commandIds: envelopes.map(({ commandId }) => commandId),
                  })
                )
              )
            )
          );
        }),
      });
    })
  );
}
