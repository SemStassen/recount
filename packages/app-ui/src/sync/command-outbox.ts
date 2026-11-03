import { SyncCommand } from "@recount/domain/sync";
import type { SyncCommandRejection } from "@recount/domain/sync";
import type { WorkspaceId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import type { SyncRpcs } from "@recount/protocol/rpc/v1";
import type { Array } from "effect";
import {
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
import { isDesktopOutdatedAtom } from "#runtime/desktop-version.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";
import { pendingPushCountAtom } from "#sync/pending-push-count.ts";

export type PushCommandFailure<Command extends SyncCommand> =
  | SyncCommandRejection<Command>
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof SyncRpcs>, "v1/sync/push">>
  | RpcClientError.RpcClientError
  | Cause.TimeoutError;

// After these failures the Command may or may not have applied on the server.
const isUnknownOutcome = (error: PushCommandFailure<SyncCommand>) =>
  Schema.is(RpcClientError.RpcClientError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  Cause.isTimeoutError(error);

// A push that hangs would hold up the later Commands.
const pushTimeout = Duration.seconds(10);

interface CommandOutboxShape {
  /**
   * Pushes Commands in one request, after the earlier Commands of their Workspace, and fails with
   * the error of the first rejected Command. The server applies each Command on its own, so the
   * others still apply. A push whose outcome is unknown goes again with the same Commands before
   * the next Commands of the Workspace go.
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

      // The server applies Commands in the order they arrive, so a Command is sent only after the
      // one before it has an outcome.
      const pushLock = yield* Semaphore.make(1);

      const send = Effect.fnUntraced(function* (
        workspaceId: WorkspaceId,
        commands: Array.NonEmptyReadonlyArray<SyncCommand>
      ) {
        const outcomes = yield* appRpcClient(
          "v1/sync/push",
          { commands },
          { headers: workspaceHeaders(workspaceId) }
        );

        if (!outcomes.every(CommandOutcome.guards.Rejected)) {
          yield* reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId));
        }

        const rejected = outcomes.find(CommandOutcome.guards.Rejected);

        if (rejected === undefined) {
          return yield* Effect.void;
        }

        const command = commands.find(
          ({ commandId }) => commandId === rejected.commandId
        );

        // Any rejection outside the ones this Command declares is a server bug.
        if (
          command === undefined ||
          !Schema.is(Schema.Union(SyncCommand.cases[command._tag].rejects))(
            rejected.error
          )
        ) {
          return yield* Effect.die(rejected.error);
        }

        return yield* rejected.error;
      });

      return CommandOutbox.of({
        push: Effect.fn("CommandOutbox.push")(
          function* (workspaceId, commands) {
            return yield* send(workspaceId, commands);
          },
          Effect.timeout(pushTimeout),
          Effect.retry({
            schedule: Schedule.exponential(Duration.seconds(1)),
            times: 3,
            // Only the same Command tells whether it applied: the server applies a Command id once.
            while: (error) =>
              isUnknownOutcome(error) &&
              !atomRegistry.get(isDesktopOutdatedAtom),
          }),
          // The Command may have applied after all, so the screens read the server again.
          (effect, workspaceId) =>
            Effect.tapError(effect, (error) =>
              isUnknownOutcome(error)
                ? reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId))
                : Effect.void
            ),
          (effect, _workspaceId, commands) =>
            Effect.tapDefect(effect, (defect) =>
              Effect.logError("Command push failed unexpectedly", defect).pipe(
                Effect.annotateLogs({
                  commandTags: commands.map(({ _tag }) => _tag),
                  commandIds: commands.map(({ commandId }) => commandId),
                })
              )
            ),
          (effect) => pushLock.withPermit(effect),
          (effect) =>
            Effect.acquireUseRelease(
              Effect.sync(() => {
                atomRegistry.update(pendingPushCountAtom, (count) => count + 1);
              }),
              () => effect,
              () =>
                Effect.sync(() => {
                  atomRegistry.update(
                    pendingPushCountAtom,
                    (count) => count - 1
                  );
                })
            )
        ),
      });
    })
  );
}
