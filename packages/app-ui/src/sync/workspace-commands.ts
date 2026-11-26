import type { ActionCommand } from "@recount/domain/action";
import { SyncCommand } from "@recount/domain/sync";
import { WorkspaceBusyError } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Array, Context, Effect, Layer, Schema } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { workspaceHeaders } from "#atoms/workspace-rpc.ts";
import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { ActionCommandClient } from "./action-command-client.ts";
import type { ActionFailure, ActionSuccess } from "./action-command-client.ts";
import { CommandOutbox } from "./command-outbox.ts";
import type { PushCommandFailure } from "./command-outbox.ts";
import { retryUnlessDesktopOutdated } from "./retry-unless-desktop-outdated.ts";

/** A write to one Workspace: one Command of either lane, or the Sync Commands of one save. */
export type WorkspaceMutation =
  | ActionCommand
  | SyncCommand
  | Array.NonEmptyReadonlyArray<SyncCommand>;

type WorkspaceMutationFailure =
  | ActionFailure<ActionCommand["_tag"]>
  | PushCommandFailure<SyncCommand>;

interface Mutate {
  <Command extends ActionCommand>(
    workspaceId: WorkspaceId,
    command: Command
  ): Effect.Effect<
    ActionSuccess<Command["_tag"]>,
    ActionFailure<Command["_tag"]>
  >;
  <Command extends SyncCommand>(
    workspaceId: WorkspaceId,
    command: Command
  ): Effect.Effect<void, PushCommandFailure<Command>>;
  <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    workspaceId: WorkspaceId,
    commands: Commands
  ): Effect.Effect<void, PushCommandFailure<Commands[number]>>;
  (
    workspaceId: WorkspaceId,
    mutation: WorkspaceMutation
  ): Effect.Effect<unknown, WorkspaceMutationFailure>;
}

interface WorkspaceCommandsShape {
  /**
   * Sends a Sync Command through the outbox and an Action as its own RPC, then refreshes all of
   * the Workspace's data, whatever the outcome.
   */
  readonly mutate: Mutate;
}

export class WorkspaceCommands extends Context.Service<
  WorkspaceCommands,
  WorkspaceCommandsShape
>()("@recount/app-ui/WorkspaceCommands") {
  static readonly layer = Layer.effect(
    WorkspaceCommands,
    Effect.gen(function* () {
      const actionCommandClient = yield* ActionCommandClient;
      const commandOutbox = yield* CommandOutbox;
      const reactivity = yield* Reactivity.Reactivity;
      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      const send = (
        workspaceId: WorkspaceId,
        mutation: WorkspaceMutation
      ): Effect.Effect<unknown, WorkspaceMutationFailure> => {
        if (Array.isArray<WorkspaceMutation>(mutation)) {
          return commandOutbox.push(workspaceId, mutation);
        }

        if (Schema.is(SyncCommand)(mutation)) {
          return commandOutbox.push(workspaceId, [mutation]);
        }

        return retryUnlessDesktopOutdated(
          actionCommandClient.send(mutation, {
            headers: workspaceHeaders(workspaceId),
          }),
          {
            isRetryable: (error) => Schema.is(WorkspaceBusyError)(error),
            atomRegistry,
          }
        );
      };

      function mutate<Command extends ActionCommand>(
        workspaceId: WorkspaceId,
        command: Command
      ): Effect.Effect<
        ActionSuccess<Command["_tag"]>,
        ActionFailure<Command["_tag"]>
      >;
      function mutate<Command extends SyncCommand>(
        workspaceId: WorkspaceId,
        command: Command
      ): Effect.Effect<void, PushCommandFailure<Command>>;
      function mutate<
        Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
      >(
        workspaceId: WorkspaceId,
        commands: Commands
      ): Effect.Effect<void, PushCommandFailure<Commands[number]>>;
      function mutate(
        workspaceId: WorkspaceId,
        mutation: WorkspaceMutation
      ): Effect.Effect<unknown, WorkspaceMutationFailure>;
      function mutate(
        workspaceId: WorkspaceId,
        mutation: WorkspaceMutation
      ): Effect.Effect<unknown, unknown> {
        return send(workspaceId, mutation).pipe(
          Effect.ensuring(
            reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId))
          ),
          Effect.withSpan("WorkspaceCommands.mutate")
        );
      }

      return WorkspaceCommands.of({ mutate });
    })
  );
}

/** The app's one instance of the entry, shared by the app runtime and the atom runtimes. */
export const workspaceCommandsLayer = WorkspaceCommands.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      ActionCommandClient.layer,
      CommandOutbox.layer.pipe(Layer.provide(AppRpcClient.layer))
    )
  )
);
