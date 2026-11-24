import { WorkspaceCommand } from "@recount/domain/sync";
import type {
  SyncCommand,
  WorkspaceCommandRejection,
} from "@recount/domain/sync";
import { makeCommandEnvelope } from "@recount/kernel";
import type { CommandEnvelope, WorkspaceId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc";
import type { AppRpcs } from "@recount/protocol/rpc";
import {
  Array,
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
import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "#runtime/is-desktop-outdated-atom.ts";

export type PushCommandFailure<Command extends WorkspaceCommand> =
  | WorkspaceCommandRejection<Command>
  | Rpc.Error<Rpc.ExtractTag<RpcGroup.Rpcs<typeof AppRpcs>, "sync/push">>
  | RpcClientError.RpcClientError
  | Cause.TimeoutError;

// After these failures the Command may or may not have applied on the server.
const isUnknownOutcome = (error: PushCommandFailure<WorkspaceCommand>) =>
  Schema.is(RpcClientError.RpcClientError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  Cause.isTimeoutError(error);

// A push that hangs would hold up the later Commands.
const pushTimeout = Duration.seconds(10);

// A Command sent on its own holds up nothing, and an Import reads its provider before it applies.
const sendTimeout = Duration.seconds(60);

export type WorkspaceCommandSchema = (typeof WorkspaceCommand.members)[number];

const isRejectionOf = <Command extends WorkspaceCommand>(
  command: Command,
  error: unknown
): error is WorkspaceCommandRejection<Command> =>
  Schema.is(WorkspaceCommand.cases[command._tag].error)(error);

const failWith = <Command extends WorkspaceCommand>(
  envelopes: ReadonlyArray<CommandEnvelope<Command>>,
  { commandId, error }: Extract<CommandOutcome, { _tag: "Rejected" }>
): Effect.Effect<never, WorkspaceCommandRejection<Command>> => {
  const command = envelopes.find(
    (envelope) => envelope.commandId === commandId
  )?.command;

  // Any rejection outside the ones this Command declares is a server bug.
  if (command === undefined || !isRejectionOf(command, error)) {
    return Effect.die(error);
  }

  return Effect.fail(error);
};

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
  /**
   * Sends one Command now, outside the queue, and returns its result. A send whose outcome is
   * unknown goes again with the same Command id, so the server applies it once and answers each
   * time with the first result.
   */
  readonly send: <Command extends WorkspaceCommandSchema>(
    workspaceId: WorkspaceId,
    schema: Command,
    command: Command["Type"]
  ) => Effect.Effect<
    Command["success"]["Type"],
    PushCommandFailure<Command["Type"]>
  >;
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

      // Answers the result of each Command, in order.
      const deliver = Effect.fnUntraced(function* <
        Command extends WorkspaceCommand,
      >(
        workspaceId: WorkspaceId,
        envelopes: Array.NonEmptyReadonlyArray<CommandEnvelope<Command>>
      ) {
        const outcomes = yield* appRpcClient(
          "sync/push",
          { commands: envelopes },
          { headers: workspaceHeaders(workspaceId) }
        );

        if (!outcomes.every(CommandOutcome.isAnyOf(["Rejected"]))) {
          yield* reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId));
        }

        const rejected = outcomes.find(CommandOutcome.isAnyOf(["Rejected"]));

        if (rejected === undefined) {
          return outcomes.map((outcome) =>
            CommandOutcome.isAnyOf(["Applied"])(outcome) ? outcome.result : null
          );
        }

        return yield* failWith(envelopes, rejected);
      });

      const deliverUntilKnown = <Command extends WorkspaceCommand>(
        workspaceId: WorkspaceId,
        envelopes: Array.NonEmptyReadonlyArray<CommandEnvelope<Command>>,
        timeout: Duration.Duration
      ) =>
        deliver(workspaceId, envelopes).pipe(
          Effect.timeout(timeout),
          Effect.retry({
            schedule: Schedule.exponential(Duration.seconds(1)),
            times: 3,
            // Only the same Command tells whether it applied: the server applies a Command id once.
            while: (error) =>
              isUnknownOutcome(error) &&
              !atomRegistry.get(isDesktopOutdatedAtom),
          }),
          // The Command may have applied after all, so the screens read the server again.
          Effect.tapError((error) =>
            isUnknownOutcome(error)
              ? reactivity.invalidate(allWorkspaceReactivityKeys(workspaceId))
              : Effect.void
          ),
          Effect.tapDefect((defect) =>
            Effect.logError("Command push failed unexpectedly", defect).pipe(
              Effect.annotateLogs({
                commandTags: envelopes.map(({ command }) => command._tag),
                commandIds: envelopes.map(({ commandId }) => commandId),
              })
            )
          )
        );

      return CommandOutbox.of({
        // The envelopes are made once, outside the retries, so every resend carries the same
        // Command ids.
        push: (workspaceId, commands) =>
          deliverUntilKnown(
            workspaceId,
            Array.map(commands, makeCommandEnvelope),
            pushTimeout
          ).pipe(
            Effect.asVoid,
            (effect) => pushLock.withPermit(effect),
            Effect.withSpan("CommandOutbox.push")
          ),
        send: Effect.fn("CommandOutbox.send")(
          function* (workspaceId, schema, command) {
            const [result] = yield* deliverUntilKnown(
              workspaceId,
              [makeCommandEnvelope(command)],
              sendTimeout
            );

            return yield* Schema.decodeUnknownEffect(
              Schema.toCodecJson(schema.success)
            )(result).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
