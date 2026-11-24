import { WorkspaceCommand } from "@recount/domain/sync";
import type {
  WorkspaceCommandEnvelope,
  WorkspaceCommandRejection,
} from "@recount/domain/sync";
import { Transaction, WorkspaceActor } from "@recount/kernel";
import type { CommandEnvelope } from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";

import { CommandLog } from "#command-log";
import type { LoggedCommand } from "#command-log";

import { CommandOperations } from "./command-operations.ts";

interface CommandDispatcherShape {
  /**
   * Applies a Workspace Command and logs it, with its result, in one transaction. A Command id
   * already in the log runs nothing and returns the result of its first delivery. The result is
   * the Command's success, encoded, as the log stores it.
   */
  readonly dispatch: <Command extends WorkspaceCommand>(
    envelope: CommandEnvelope<Command>
  ) => Effect.Effect<Schema.Json, WorkspaceCommandRejection<Command>>;
}

/** Logs and applies each Workspace Command, in the Workspace's write order. */
export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;
      const commandLog = yield* CommandLog;
      const commandOperations = yield* CommandOperations;

      const withWorkspaceTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      // A Command id names one Command by one Workspace Member, so another Member never reads
      // its result.
      const replay = (
        { commandId, command }: WorkspaceCommandEnvelope,
        logged: LoggedCommand
      ) => {
        if (
          logged.tag !== command._tag ||
          logged.workspaceMemberId !== workspaceActor.workspaceMemberId
        ) {
          return Effect.die(
            new Error(
              `Command id ${commandId} is already logged for another Command.`
            )
          );
        }

        return Effect.annotateCurrentSpan("command.replayed", true).pipe(
          Effect.as(logged.result)
        );
      };

      const dispatch = Effect.fn("CommandDispatcher.dispatch")(function* (
        envelope: WorkspaceCommandEnvelope
      ) {
        const { commandId, command } = envelope;

        const logged = yield* commandLog.find(commandId);

        if (Option.isSome(logged)) {
          return yield* replay(envelope, logged.value);
        }

        // Access and provider calls run before the Workspace's write order is held.
        const apply = yield* WorkspaceCommand.match(command, commandOperations);

        return yield* withWorkspaceTransaction(
          Effect.gen(function* () {
            // A delivery of the same id committed since the lookup above.
            if (!(yield* commandLog.append(envelope))) {
              const earlier = yield* commandLog.find(commandId);

              return yield* replay(envelope, Option.getOrThrow(earlier));
            }

            const success = yield* apply;

            const result = yield* Schema.encodeUnknownEffect(
              Schema.toCodecJson(WorkspaceCommand.cases[command._tag].success)
            )(success).pipe(Effect.orDie);

            yield* commandLog.saveResult(commandId, result);

            return result;
          })
        );
      });

      return CommandDispatcher.of({ dispatch });
    })
  );
}
