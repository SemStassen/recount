import {
  CommandConflictError,
  SyncCommand,
  SyncCommandEnvelope,
  UnknownRejection,
} from "@recount/domain/sync";
import type { SyncCommandRejection } from "@recount/domain/sync";
import {
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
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
        Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
      >(
        workspaceId: WorkspaceId,
        commands: Commands,
        envelopes: Array.NonEmptyReadonlyArray<SyncCommandEnvelope>
      ): Effect.fn.Return<void, PushCommandFailure<Commands[number]>> {
        const outcomes = yield* appRpcClient(
          "sync/push",
          { commands: envelopes },
          { headers: workspaceHeaders(workspaceId) }
        );

        if (
          outcomes.length !== envelopes.length ||
          outcomes.some(
            (outcome, index) =>
              outcome.commandId !== envelopes[index]?.commandId
          )
        ) {
          return yield* Effect.die(
            new Error("Sync push response did not match pushed Command ids.")
          );
        }

        let didInvalidate = false;

        if (outcomes.some(CommandOutcome.isAnyOf(["Applied", "Duplicate"]))) {
          didInvalidate = true;
          yield* invalidateWorkspace(workspaceId);
        }

        const firstFailureIndex = outcomes.findIndex(
          CommandOutcome.isAnyOf(["Rejected", "Conflict"])
        );

        const firstFailure =
          firstFailureIndex === -1 ? undefined : outcomes[firstFailureIndex];

        if (firstFailure === undefined) {
          return yield* Effect.void;
        }

        if (!didInvalidate) {
          yield* invalidateWorkspace(workspaceId);
        }

        if (Schema.is(CommandOutcome.cases.Conflict)(firstFailure)) {
          return yield* new CommandConflictError({
            commandId: firstFailure.commandId,
          });
        }

        if (!Schema.is(CommandOutcome.cases.Rejected)(firstFailure)) {
          return yield* Effect.void;
        }

        if (Schema.is(UnknownRejection)(firstFailure.error)) {
          return yield* firstFailure.error;
        }

        const matchedCommand = commands[firstFailureIndex];
        const tag: Commands[number]["_tag"] | undefined = matchedCommand?._tag;

        if (tag === undefined) {
          return yield* Effect.die(
            new Error("Sync push response index out of range.")
          );
        }

        const isDeclaredRejection = (
          error: unknown
        ): error is SyncCommandRejection<Commands[number]> =>
          Schema.is(SyncCommand.cases[tag].error)(error);

        const rejectionError = firstFailure.error;

        if (!isDeclaredRejection(rejectionError)) {
          return yield* Effect.die(
            new Error(
              `Server rejected Command ${firstFailure.commandId} with undeclared error ${rejectionError._tag}.`
            )
          );
        }

        const rejection: Effect.Effect<
          never,
          SyncCommandRejection<Commands[number]>
        > = Effect.fail(rejectionError);

        return yield* rejection;
      });

      const deliverUntilKnown = <
        Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
      >(
        workspaceId: WorkspaceId,
        commands: Commands,
        envelopes: Array.NonEmptyReadonlyArray<SyncCommandEnvelope>
      ): Effect.Effect<void, PushCommandFailure<Commands[number]>> =>
        deliverOnce<Commands>(workspaceId, commands, envelopes).pipe(
          Effect.timeout(pushTimeout),
          Effect.retry({
            schedule: Schedule.exponential(Duration.seconds(1)),
            times: 3,
            while: (error) =>
              isRetryableOutcome(error) &&
              !atomRegistry.get(isDesktopOutdatedAtom),
          }),
          Effect.tapError((error) => {
            if (isRetryableOutcome(error)) {
              return invalidateWorkspace(workspaceId);
            }

            if (Schema.is(RpcClientError.RpcClientError)(error)) {
              return invalidateWorkspace(workspaceId);
            }

            if (Schema.is(WorkspaceAccessDeniedError)(error)) {
              return invalidateWorkspace(workspaceId);
            }

            return Effect.void;
          })
        );

      return CommandOutbox.of({
        push: Effect.fn("CommandOutbox.push")(function* <
          Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
        >(
          workspaceId: WorkspaceId,
          commands: Commands
        ): Effect.fn.Return<void, PushCommandFailure<Commands[number]>> {
          const envelopes = Array.map(commands, (command) =>
            SyncCommandEnvelope.make({ command })
          );

          const lock = lockForWorkspace(workspaceId);

          yield* lock.withPermits(1)(
            deliverUntilKnown(workspaceId, commands, envelopes).pipe(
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
