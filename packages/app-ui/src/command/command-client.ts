import { isSyncCommand, makeCommandEnvelope } from "@recount/domain/command";
import type {
  CommandResultOf,
  ServerOnlyCommand,
  SyncCommand,
} from "@recount/domain/command";
import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Array, Context, Effect, Layer } from "effect";
import type { Cause } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";

import {
  deliverUntilKnown,
  serverOnlyCommandTimeout,
} from "./command-delivery.ts";
import { CommandOutbox } from "./command-outbox.ts";
import type {
  PushCommandFailure,
  SyncCommandResults,
} from "./command-outbox.ts";
import { CommandRpcClient } from "./command-rpc-client.ts";
import type {
  ServerOnlyFailure,
  ServerOnlyResult,
} from "./server-only-command-rpc-calls.ts";

export type WorkspaceMutation =
  | ServerOnlyCommand
  | SyncCommand
  | Array.NonEmptyReadonlyArray<SyncCommand>;

type MutationResult<Mutation extends WorkspaceMutation> =
  Mutation extends ServerOnlyCommand
    ? ServerOnlyResult<Mutation["_tag"]>
    : Mutation extends SyncCommand
      ? CommandResultOf<Mutation>
      : Mutation extends Array.NonEmptyReadonlyArray<SyncCommand>
        ? SyncCommandResults<Mutation>
        : never;

type MutationFailure<Mutation extends WorkspaceMutation> =
  Mutation extends ServerOnlyCommand
    ? ServerOnlyFailure<Mutation["_tag"]> | Cause.TimeoutError
    : Mutation extends SyncCommand
      ? PushCommandFailure<Mutation>
      : Mutation extends Array.NonEmptyReadonlyArray<SyncCommand>
        ? PushCommandFailure<Mutation[number]>
        : never;

interface CommandClientShape {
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
          { timeout: serverOnlyCommandTimeout, atomRegistry }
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
        return Effect.suspend(() => send(workspaceId, mutation)).pipe(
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

export const mutateWorkspace = Effect.fnUntraced(function* <
  const Mutation extends WorkspaceMutation,
>(mutation: Mutation) {
  const commandClient = yield* CommandClient;
  const currentWorkspace = yield* CurrentWorkspace;

  return yield* commandClient.mutate(currentWorkspace.id, mutation);
});
