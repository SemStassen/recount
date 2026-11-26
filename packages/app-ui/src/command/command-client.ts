import { isSyncCommand, makeCommandEnvelope } from "@recount/domain/command";
import type {
  ActionCommand,
  CommandResultOf,
  SyncCommand,
} from "@recount/domain/command";
import type { WorkspaceId } from "@recount/kernel";
import { Array, Context, Effect, Layer } from "effect";
import type { Cause } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { workspaceHeaders } from "#atoms/workspace-rpc.ts";

import { actionTimeout, deliverUntilKnown } from "./command-delivery.ts";
import { CommandOutbox } from "./command-outbox.ts";
import type {
  PushCommandFailure,
  SyncCommandResults,
} from "./command-outbox.ts";
import { CommandRpcClient } from "./command-rpc-client.ts";
import type { ActionFailure, ActionResult } from "./command-rpc-client.ts";

/** A write to one Workspace: one Command of either lane, or the Sync Commands of one save. */
export type WorkspaceMutation =
  | ActionCommand
  | SyncCommand
  | Array.NonEmptyReadonlyArray<SyncCommand>;

type MutationResult<Mutation extends WorkspaceMutation> =
  Mutation extends ActionCommand
    ? ActionResult<Mutation["_tag"]>
    : Mutation extends SyncCommand
      ? CommandResultOf<Mutation>
      : Mutation extends Array.NonEmptyReadonlyArray<SyncCommand>
        ? SyncCommandResults<Mutation>
        : never;

type MutationFailure<Mutation extends WorkspaceMutation> =
  Mutation extends ActionCommand
    ? ActionFailure<Mutation["_tag"]> | Cause.TimeoutError
    : Mutation extends SyncCommand
      ? PushCommandFailure<Mutation>
      : Mutation extends Array.NonEmptyReadonlyArray<SyncCommand>
        ? PushCommandFailure<Mutation[number]>
        : never;

interface CommandClientShape {
  /**
   * Sends a Sync Command through the outbox and an Action as its own RPC, in one envelope for
   * every retry, then refreshes all of the Workspace's data, whatever the outcome. The Sync
   * Commands of one call go as one group, which applies all or none.
   */
  readonly mutate: <const Mutation extends WorkspaceMutation>(
    workspaceId: WorkspaceId,
    mutation: Mutation
  ) => Effect.Effect<MutationResult<Mutation>, MutationFailure<Mutation>>;
}

export class CommandClient extends Context.Service<
  CommandClient,
  CommandClientShape
>()("@recount/app-ui/CommandClient") {
  static readonly layer = Layer.effect(
    CommandClient,
    Effect.gen(function* () {
      const commandRpcClient = yield* CommandRpcClient;
      const commandOutbox = yield* CommandOutbox;
      const reactivity = yield* Reactivity.Reactivity;
      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      const send = (
        workspaceId: WorkspaceId,
        mutation: WorkspaceMutation
      ): Effect.Effect<unknown, MutationFailure<WorkspaceMutation>> => {
        if (Array.isArray<WorkspaceMutation>(mutation)) {
          return commandOutbox.push(workspaceId, mutation);
        }

        if (isSyncCommand(mutation)) {
          return commandOutbox
            .push(workspaceId, [mutation])
            .pipe(Effect.map(([result]) => result));
        }

        return deliverUntilKnown(
          commandRpcClient.send(makeCommandEnvelope(mutation), {
            headers: workspaceHeaders(workspaceId),
          }),
          { timeout: actionTimeout, atomRegistry }
        );
      };

      function mutate<const Mutation extends WorkspaceMutation>(
        workspaceId: WorkspaceId,
        mutation: Mutation
      ): Effect.Effect<MutationResult<Mutation>, MutationFailure<Mutation>>;
      function mutate(
        workspaceId: WorkspaceId,
        mutation: WorkspaceMutation
      ): Effect.Effect<unknown, MutationFailure<WorkspaceMutation>> {
        return send(workspaceId, mutation).pipe(
          Effect.ensuring(
            reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId))
          ),
          Effect.withSpan("CommandClient.mutate")
        );
      }

      return CommandClient.of({ mutate });
    })
  );
}

/** The app's one instance of the entry, shared by the app runtime and the atom runtimes. */
export const commandClientLayer = CommandClient.layer.pipe(
  Layer.provide(CommandOutbox.layer),
  Layer.provide(CommandRpcClient.layer)
);
