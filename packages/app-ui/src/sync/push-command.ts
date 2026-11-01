import type {
  WorkspaceCommand,
  WorkspaceCommandFailure,
} from "@recount/domain/sync";
import type { WorkspaceId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import type { SyncRpcs } from "@recount/protocol/rpc/v1";
import { Cause, Duration, Effect, Schedule, Semaphore } from "effect";
import { HttpApiError } from "effect/http-api";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";
import type { Rpc, RpcGroup } from "effect/rpc";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { workspaceHeaders } from "#atoms/workspace-rpc.ts";
import { isDesktopOutdatedAtom } from "#runtime/desktop-version.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

// One lane for each Workspace. The server applies the Commands of a Workspace in the order they
// arrive, so a Command is sent only after the one before it has an outcome.
const lanes = new Map<WorkspaceId, Semaphore.Semaphore>();

const laneFor = (workspaceId: WorkspaceId) => {
  const existing = lanes.get(workspaceId);

  if (existing !== undefined) {
    return existing;
  }

  const lane = Semaphore.makeUnsafe(1);
  lanes.set(workspaceId, lane);

  return lane;
};

/** Why a push of this Command failed: its rejection, or an outcome that stayed unknown. */
export type PushCommandFailure<Command extends WorkspaceCommand> =
  | WorkspaceCommandFailure<Command>
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof SyncRpcs>, "v1/sync/push">>
  | RpcClientError.RpcClientError
  | Cause.TimeoutError;

// A push that hangs would hold its Workspace's lane.
const pushTimeout = Duration.seconds(30);

/**
 * Pushes one Command after the earlier Commands of its Workspace and fails with the error of a
 * rejected Command. A push whose outcome is unknown goes again with the same Command before the
 * lane moves on. Each attempt gets its own atom, so concurrent writes do not interrupt each other.
 * The atom runs in the RPC runtime, because the Reactivity of that runtime refreshes the queries.
 */
export const pushCommand = <Command extends WorkspaceCommand>(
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
  ).pipe(
    Effect.retry({
      schedule: Schedule.exponential(Duration.seconds(1)),
      times: 3,
      // After these failures the Command may or may not have applied on the server. Only the
      // same Command answers that: the server applies a Command id once.
      while: (error) =>
        (error instanceof RpcClientError.RpcClientError ||
          error instanceof HttpApiError.InternalServerError ||
          Cause.isTimeoutError(error)) &&
        !appAtomRegistry.get(isDesktopOutdatedAtom),
    }),
    Semaphore.withPermit(laneFor(workspaceId))
  );
