import {
  isDeclaredSyncCommandRejection,
  SyncCommandEnvelope,
} from "@recount/domain/sync";
import type { SyncCommand, SyncCommandRejection } from "@recount/domain/sync";
import { WorkspaceBusyError } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import type { AppRpcs } from "@recount/protocol/rpc";
import {
  CommandOutcome,
  maxSyncPushBatchSize,
  UnknownRejection,
} from "@recount/protocol/rpc/sync";
import {
  Array,
  Cause,
  Context,
  Duration,
  Effect,
  Layer,
  Schedule,
  Schema,
  Semaphore,
} from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";
import type { Rpc, RpcGroup } from "effect/rpc";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { workspaceHeaders } from "#atoms/workspace-rpc.ts";
import { isRetryableRpcClientError } from "#lib/is-transport-failure.ts";
import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "#runtime/is-desktop-outdated-atom.ts";

import { CommandConflictError } from "./command-conflict-error.ts";

type SyncPushTransportFailure =
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof AppRpcs>, "sync/push">>
  | RpcClientError.RpcClientError;

export type PushCommandFailure<Command extends SyncCommand> =
  | SyncCommandRejection<Command>
  | UnknownRejection
  | CommandConflictError
  | SyncPushTransportFailure
  | Cause.TimeoutError;

interface QueuedCommand<Command extends SyncCommand> {
  readonly envelope: SyncCommandEnvelope;
  readonly command: Command;
}

const pushTimeout = Duration.seconds(10);

const isRetryableFailure = (error: PushCommandFailure<SyncCommand>): boolean =>
  Cause.isTimeoutError(error) ||
  Schema.is(WorkspaceBusyError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  (Schema.is(RpcClientError.RpcClientError)(error) &&
    isRetryableRpcClientError(error));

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
      const reactivity = yield* Reactivity.Reactivity;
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

      const invalidateWorkspace = (workspaceId: WorkspaceId) =>
        reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId));

      const deliverOnce = Effect.fnUntraced(function* <
        Command extends SyncCommand,
      >(
        workspaceId: WorkspaceId,
        batch: Array.NonEmptyReadonlyArray<QueuedCommand<Command>>
      ): Effect.fn.Return<void, PushCommandFailure<Command>> {
        const outcomes = yield* appRpcClient(
          "sync/push",
          { commands: batch.map(({ envelope }) => envelope) },
          { headers: workspaceHeaders(workspaceId) }
        );

        const paired = Array.zip(batch, outcomes);

        if (
          outcomes.length !== batch.length ||
          paired.some(
            ([{ envelope }, outcome]) =>
              outcome.commandId !== envelope.commandId
          )
        ) {
          return yield* Effect.die(
            new Error("Sync push response did not match pushed Command ids.")
          );
        }

        for (const [{ command }, outcome] of paired) {
          if (CommandOutcome.isAnyOf(["Applied", "Duplicate"])(outcome)) {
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
            SyncCommandRejection<Command>
          > = Effect.fail(outcome.error);

          return yield* rejection;
        }

        return yield* Effect.void;
      });

      const deliverBatchUntilKnown = <Command extends SyncCommand>(
        workspaceId: WorkspaceId,
        batch: Array.NonEmptyReadonlyArray<QueuedCommand<Command>>
      ): Effect.Effect<void, PushCommandFailure<Command>> =>
        deliverOnce(workspaceId, batch).pipe(
          Effect.timeout(pushTimeout),
          Effect.retry({
            schedule: Schedule.exponential(Duration.seconds(1)).pipe(
              Schedule.jittered
            ),
            times: 3,
            while: (error) =>
              isRetryableFailure(error) &&
              !atomRegistry.get(isDesktopOutdatedAtom),
          })
        );

      return CommandOutbox.of({
        push: Effect.fn("CommandOutbox.push")(function* <
          Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
        >(
          workspaceId: WorkspaceId,
          commands: Commands
        ): Effect.fn.Return<void, PushCommandFailure<Commands[number]>> {
          const queued = Array.map(
            commands,
            (command): QueuedCommand<Commands[number]> => ({
              envelope: SyncCommandEnvelope.make({ command }),
              command,
            })
          );

          const batches = Array.chunksOf(queued, maxSyncPushBatchSize);
          const lock = lockForWorkspace(workspaceId);

          yield* lock.withPermits(1)(
            Effect.forEach(
              batches,
              (batch) => deliverBatchUntilKnown(workspaceId, batch),
              { concurrency: 1, discard: true }
            ).pipe(
              Effect.ensuring(invalidateWorkspace(workspaceId)),
              Effect.tapDefect((defect) =>
                Effect.logError(
                  "Command push failed unexpectedly",
                  defect
                ).pipe(
                  Effect.annotateLogs({
                    commandTags: queued.map(({ command }) => command._tag),
                    commandIds: queued.map(
                      ({ envelope }) => envelope.commandId
                    ),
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
