import type { SyncCommand, SyncCommandFailure } from "@recount/domain/sync";
import type { WorkspaceId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import type { SyncRpcs } from "@recount/protocol/rpc/v1";
import {
  Cause,
  Context,
  Duration,
  Effect,
  Layer,
  RcMap,
  Schedule,
  Semaphore,
} from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";
import type { Rpc, RpcGroup } from "effect/rpc";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { workspaceHeaders } from "#atoms/workspace-rpc.ts";
import { isDesktopOutdatedAtom } from "#runtime/desktop-version.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

/** Why a push of this Command failed: its rejection, or an outcome that stayed unknown. */
export type PushCommandFailure<Command extends SyncCommand> =
  | SyncCommandFailure<Command>
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof SyncRpcs>, "v1/sync/push">>
  | RpcClientError.RpcClientError
  | Cause.TimeoutError;

// A push that hangs would hold up the later Commands of its Workspace.
const pushTimeout = Duration.seconds(30);

// Each attempt gets its own atom, so concurrent writes do not interrupt each other. The atom runs
// in the RPC runtime, because the Reactivity of that runtime refreshes the queries.
const send = <Command extends SyncCommand>(
  workspaceId: WorkspaceId,
  command: Command
): Effect.Effect<void, PushCommandFailure<Command>> =>
  Effect.suspend(() =>
    AtomRegistry.getResult(
      appAtomRegistry,
      AppRpcClient.runtime.atom(
        Effect.gen(function* () {
          const appRpcClient = yield* AppRpcClient;

          const outcomes = yield* appRpcClient(
            "v1/sync/push",
            { commands: [command] },
            { headers: workspaceHeaders(workspaceId) }
          );

          const rejected = outcomes.find(CommandOutcome.guards.Rejected);

          // The server rejects a Command only with that Command's declared failures.
          if (rejected !== undefined) {
            return yield* rejected.error;
          }

          return yield* Reactivity.invalidate(
            allWorkspaceReactivityKeys(workspaceId)
          );
        })
      )
    ).pipe(Effect.timeout(pushTimeout))
  );

interface CommandOutboxShape {
  /**
   * Pushes one Command after the earlier Commands of its Workspace and fails with the error of a
   * rejected Command. A push whose outcome is unknown goes again with the same Command before the
   * next Command of the Workspace goes.
   */
  readonly push: <Command extends SyncCommand>(
    workspaceId: WorkspaceId,
    command: Command
  ) => Effect.Effect<void, PushCommandFailure<Command>>;
}

/** Sends the Commands of this client to the server, one at a time for each Workspace. */
export class CommandOutbox extends Context.Service<
  CommandOutbox,
  CommandOutboxShape
>()("@recount/CommandOutbox") {
  static readonly layer = Layer.effect(
    CommandOutbox,
    Effect.gen(function* () {
      // The server applies the Commands of a Workspace in the order they arrive, so a Command is
      // sent only after the one before it has an outcome.
      const workspaceLocks = yield* RcMap.make({
        lookup: (_workspaceId: WorkspaceId) => Semaphore.make(1),
      });

      return CommandOutbox.of({
        push: (workspaceId, command) =>
          send(workspaceId, command).pipe(
            Effect.retry({
              schedule: Schedule.exponential(Duration.seconds(1)),
              times: 3,
              // After these failures the Command may or may not have applied on the server. Only
              // the same Command answers that: the server applies a Command id once.
              while: (error) =>
                (error instanceof RpcClientError.RpcClientError ||
                  error instanceof HttpApiError.InternalServerError ||
                  Cause.isTimeoutError(error)) &&
                !appAtomRegistry.get(isDesktopOutdatedAtom),
            }),
            (attempts) =>
              RcMap.get(workspaceLocks, workspaceId).pipe(
                Effect.flatMap((workspaceLock) =>
                  workspaceLock.withPermit(attempts)
                ),
                Effect.scoped
              )
          ),
      });
    })
  );
}
