import { isSyncCommand, makeCommandEnvelope } from "@recount/domain/command";
import type {
  ActionCommand,
  CommandResultOf,
  SyncCommand,
} from "@recount/domain/command";
import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Array, Context, Effect, Layer } from "effect";
import type { Cause } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { allWorkspaceReactivityKeys } from "#atoms/reactivity-keys.ts";

import { actionTimeout, deliverUntilKnown } from "./command-delivery.ts";
import { CommandOutbox } from "./command-outbox.ts";
import type {
  PushCommandFailure,
  SyncCommandResults,
} from "./command-outbox.ts";
import { CommandRpcClient } from "./command-rpc-client.ts";
import type { ActionFailure, ActionResult } from "./command-rpc-client.ts";

export type WorkspaceCommandInput =
  | ActionCommand
  | SyncCommand
  | Array.NonEmptyReadonlyArray<SyncCommand>;

type CommandInputResult<Input extends WorkspaceCommandInput> =
  Input extends ActionCommand
    ? ActionResult<Input["_tag"]>
    : Input extends SyncCommand
      ? CommandResultOf<Input>
      : Input extends Array.NonEmptyReadonlyArray<SyncCommand>
        ? SyncCommandResults<Input>
        : never;

type CommandInputFailure<Input extends WorkspaceCommandInput> =
  Input extends ActionCommand
    ? ActionFailure<Input["_tag"]> | Cause.TimeoutError
    : Input extends SyncCommand
      ? PushCommandFailure<Input>
      : Input extends Array.NonEmptyReadonlyArray<SyncCommand>
        ? PushCommandFailure<Input[number]>
        : never;

interface CommandClientShape {
  readonly mutate: <const Input extends WorkspaceCommandInput>(
    workspaceId: WorkspaceId,
    input: Input
  ) => Effect.Effect<CommandInputResult<Input>, CommandInputFailure<Input>>;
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
        input: WorkspaceCommandInput
      ): Effect.Effect<unknown, CommandInputFailure<WorkspaceCommandInput>> => {
        if (Array.isArray<WorkspaceCommandInput>(input)) {
          return commandOutbox.push(workspaceId, input);
        }

        if (isSyncCommand(input)) {
          return commandOutbox
            .push(workspaceId, [input])
            .pipe(Effect.map(([result]) => result));
        }

        return deliverUntilKnown(
          commandRpcClient.send(makeCommandEnvelope(input), {
            headers: workspaceHeaders(workspaceId),
          }),
          { timeout: actionTimeout, atomRegistry }
        );
      };

      function mutate<const Input extends WorkspaceCommandInput>(
        workspaceId: WorkspaceId,
        input: Input
      ): Effect.Effect<CommandInputResult<Input>, CommandInputFailure<Input>>;
      function mutate(
        workspaceId: WorkspaceId,
        input: WorkspaceCommandInput
      ): Effect.Effect<unknown, CommandInputFailure<WorkspaceCommandInput>> {
        return Effect.suspend(() => send(workspaceId, input)).pipe(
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
