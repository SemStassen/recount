import { SyncCommand } from "@recount/domain/sync";
import type { SyncCommandRejection } from "@recount/domain/sync";
import type { WorkspaceId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import type { SyncRpcs } from "@recount/protocol/rpc/v1";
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
   * Pushes one Command after the earlier Commands of its Workspace and fails with the error of a
   * rejected Command. A push whose outcome is unknown goes again with the same Command before the
   * next Command of the Workspace goes.
   */
  readonly push: <Command extends SyncCommand>(
    workspaceId: WorkspaceId,
    command: Command
  ) => Effect.Effect<void, PushCommandFailure<Command>>;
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
        command: SyncCommand
      ) {
        const outcomes = yield* appRpcClient(
          "v1/sync/push",
          { commands: [command] },
          { headers: workspaceHeaders(workspaceId) }
        );

        const rejected = outcomes.find(CommandOutcome.guards.Rejected);

        if (rejected !== undefined) {
          // Any rejection outside the ones this Command declares is a server bug.
          if (
            !Schema.is(Schema.Union(SyncCommand.cases[command._tag].rejects))(
              rejected.error
            )
          ) {
            return yield* Effect.die(rejected.error);
          }

          return yield* rejected.error;
        }

        return yield* reactivity.invalidate(
          allWorkspaceReactivityKeys(workspaceId)
        );
      });

      return CommandOutbox.of({
        push: Effect.fn("CommandOutbox.push")(
          function* (workspaceId, command) {
            return yield* send(workspaceId, command);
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
          (effect, _workspaceId, command) =>
            Effect.tapDefect(effect, (defect) =>
              Effect.logError("Command push failed unexpectedly", defect).pipe(
                Effect.annotateLogs({
                  commandTag: command._tag,
                  commandId: command.commandId,
                })
              )
            ),
          (effect) => pushLock.withPermit(effect)
        ),
      });
    })
  );
}
