import type { ActionCommand } from "@recount/domain/action";
import { makeCommandEnvelope } from "@recount/domain/command";
import type { CommandResult } from "@recount/domain/command";
import { SyncCommand } from "@recount/domain/sync";
import type { WorkspaceId } from "@recount/kernel";
import { Array, Context, Effect, Layer, Schema } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { workspaceHeaders } from "#atoms/workspace-rpc.ts";

import { ActionCommandClient } from "./action-command-client.ts";
import type { ActionFailure, ActionSuccess } from "./action-command-client.ts";
import { CommandOutbox } from "./command-outbox.ts";
import type {
  PushCommandFailure,
  SyncCommandResults,
} from "./command-outbox.ts";
import { isRetryableCommandFailure } from "./is-retryable-command-failure.ts";
import { retryUnlessDesktopOutdated } from "./retry-unless-desktop-outdated.ts";
import { SyncPushClient } from "./sync-push-client.ts";

/** A write to one Workspace: one Command of either lane, or the Sync Commands of one save. */
export type WorkspaceMutation =
  | ActionCommand
  | SyncCommand
  | Array.NonEmptyReadonlyArray<SyncCommand>;

type WorkspaceMutationFailure =
  | ActionFailure<ActionCommand["_tag"]>
  | PushCommandFailure<SyncCommand>;

export class WorkspaceCommands extends Context.Service<WorkspaceCommands>()(
  "@recount/app-ui/WorkspaceCommands",
  {
    make: Effect.gen(function* () {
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
          return commandOutbox
            .push(workspaceId, [mutation])
            .pipe(Effect.map(([result]) => result));
        }

        const envelope = makeCommandEnvelope(mutation);

        return retryUnlessDesktopOutdated(
          actionCommandClient.send(envelope, {
            headers: workspaceHeaders(workspaceId),
          }),
          { isRetryable: isRetryableCommandFailure, atomRegistry }
        );
      };

      /**
       * Sends a Sync Command through the outbox and an Action as its own RPC, in one envelope for
       * every retry, then refreshes all of the Workspace's data, whatever the outcome. The Sync
       * Commands of one call go as one group, which applies all or none.
       */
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
      ): Effect.Effect<CommandResult<Command>, PushCommandFailure<Command>>;
      function mutate<
        Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
      >(
        workspaceId: WorkspaceId,
        commands: Commands
      ): Effect.Effect<
        SyncCommandResults<Commands>,
        PushCommandFailure<Commands[number]>
      >;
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

      return { mutate };
    }),
  }
) {
  static readonly layer = Layer.effect(
    WorkspaceCommands,
    WorkspaceCommands.make
  );
}

/** The app's one instance of the entry, shared by the app runtime and the atom runtimes. */
export const workspaceCommandsLayer = WorkspaceCommands.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      ActionCommandClient.layer,
      CommandOutbox.layer.pipe(Layer.provide(SyncPushClient.layer))
    )
  )
);
