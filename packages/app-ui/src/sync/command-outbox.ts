import {
  CommandConflictError,
  isDeclaredSyncCommandRejection,
  SyncCommandEnvelope,
  UnknownRejection,
} from "@recount/domain/sync";
import type { SyncCommand, SyncCommandRejection } from "@recount/domain/sync";
import { WorkspaceBusyError } from "@recount/kernel";
import type { CommandId, WorkspaceId } from "@recount/kernel";
import type { AppRpcs } from "@recount/protocol/rpc";
import { CommandOutcome } from "@recount/protocol/rpc/sync";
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
import { isTransportFailure } from "#lib/is-transport-failure.ts";
import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "#runtime/is-desktop-outdated-atom.ts";

type SyncPushTransportFailure =
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof AppRpcs>, "sync/push">>
  | RpcClientError.RpcClientError;

export type PushCommandFailure<Command extends SyncCommand> =
  | SyncCommandRejection<Command>
  | UnknownRejection
  | CommandConflictError
  | SyncPushTransportFailure
  | Cause.TimeoutError;

type TypedSyncCommandEnvelope<Command extends SyncCommand> =
  SyncCommandEnvelope & {
    readonly commandId: CommandId;
    readonly command: Command;
  };

const pushTimeout = Duration.seconds(10);

const isRetryableOutcome = (error: PushCommandFailure<SyncCommand>): boolean =>
  Cause.isTimeoutError(error) ||
  Schema.is(WorkspaceBusyError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  (Schema.is(RpcClientError.RpcClientError)(error) &&
    isTransportFailure(error));

interface CommandOutboxShape {
  /**
   * Pushes Commands in one request, after the earlier Commands of their Workspace, and fails with
   * the error of the first rejected Command. The server applies each Command on its own, so the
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
        envelopes: Array.NonEmptyReadonlyArray<
          TypedSyncCommandEnvelope<Command>
        >
      ): Effect.fn.Return<void, PushCommandFailure<Command>> {
        const outcomes = yield* appRpcClient(
          "sync/push",
          { commands: envelopes },
          { headers: workspaceHeaders(workspaceId) }
        );

        const paired = Array.zip(envelopes, outcomes);

        if (
          outcomes.length !== envelopes.length ||
          paired.some(
            ([envelope, outcome]) => outcome.commandId !== envelope.commandId
          )
        ) {
          return yield* Effect.die(
            new Error("Sync push response did not match pushed Command ids.")
          );
        }

        for (const [envelope, outcome] of paired) {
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

          if (
            !isDeclaredSyncCommandRejection(envelope.command, outcome.error)
          ) {
            return yield* Effect.die(
              new Error(
                `Server rejected Command ${outcome.commandId} with undeclared error ${outcome.error._tag}.`
              )
            );
          }

          const rejection: Effect.Effect<
            never,
            SyncCommandRejection<Command>
          > = Effect.fail(outcome.error);

          return yield* rejection;
        }

        return yield* Effect.void;
      });

      const deliverUntilKnown = <Command extends SyncCommand>(
        workspaceId: WorkspaceId,
        envelopes: Array.NonEmptyReadonlyArray<
          TypedSyncCommandEnvelope<Command>
        >
      ): Effect.Effect<void, PushCommandFailure<Command>> =>
        deliverOnce(workspaceId, envelopes).pipe(
          Effect.timeout(pushTimeout),
          Effect.retry({
            schedule: Schedule.exponential(Duration.seconds(1)),
            times: 3,
            while: (error) =>
              isRetryableOutcome(error) &&
              !atomRegistry.get(isDesktopOutdatedAtom),
          }),
          Effect.ensuring(invalidateWorkspace(workspaceId))
        );

      return CommandOutbox.of({
        push: Effect.fn("CommandOutbox.push")(function* <
          Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
        >(
          workspaceId: WorkspaceId,
          commands: Commands
        ): Effect.fn.Return<void, PushCommandFailure<Commands[number]>> {
          const envelopes = Array.map(
            commands,
            (command): TypedSyncCommandEnvelope<Commands[number]> => ({
              commandId: SyncCommandEnvelope.make({ command }).commandId,
              command,
            })
          );

          const lock = lockForWorkspace(workspaceId);

          yield* lock.withPermits(1)(
            deliverUntilKnown(workspaceId, envelopes).pipe(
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
