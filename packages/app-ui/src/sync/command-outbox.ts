import { SyncCommand, SyncCommandEnvelope } from "@recount/domain/sync";
import type { SyncCommandRejectionByTag } from "@recount/domain/sync";
import type { WorkspaceId } from "@recount/kernel";
import type { AppRpcs } from "@recount/protocol/rpc";
import { makeCommandOutbox } from "@recount/sync/client";
import type { OutboxPushFailure } from "@recount/sync/client";
import { Context, Effect, Layer, Schema } from "effect";
import type { Array } from "effect";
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

export type PushCommandFailure<Command extends SyncCommand> = OutboxPushFailure<
  Command,
  SyncCommandRejectionByTag,
  SyncPushTransportFailure
>;

const isUnknownTransportOutcome = (
  error: PushCommandFailure<SyncCommand>
): boolean =>
  (Schema.is(RpcClientError.RpcClientError)(error) &&
    isTransportFailure(error)) ||
  Schema.is(HttpApiError.InternalServerError)(error);

interface CommandOutboxShape {
  /**
   * Pushes Commands in one request, after the earlier Commands of their Workspace, and fails with
   * the error of the first rejected Command. The server applies each Command on its own, so the
   * others still apply. A push whose outcome is unknown goes again with the same Commands before
   * the next Commands of that Workspace go.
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

      const outbox = makeCommandOutbox<
        SyncCommand,
        SyncCommandRejectionByTag,
        SyncPushTransportFailure
      >({
        makeEnvelope: (command) => SyncCommandEnvelope.make({ command }),
        sendBatch: (workspaceId, envelopes) =>
          appRpcClient(
            "sync/push",
            { commands: envelopes },
            { headers: workspaceHeaders(workspaceId) }
          ),
        commandCases: SyncCommand.cases,
        isUnknownTransportOutcome,
        canRetry: () => !atomRegistry.get(isDesktopOutdatedAtom),
        invalidateWorkspace: (workspaceId) =>
          reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId)),
      });

      return CommandOutbox.of({
        push: (workspaceId, commands) => outbox.push(workspaceId, commands),
      });
    })
  );
}
