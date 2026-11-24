import { WorkspaceAccessDeniedError } from "@recount/kernel";
import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc/sync";
import { CommandConflictError } from "@recount/sync/server";
import { Cause, Effect, ErrorReporter, Exit, Option, Schema } from "effect";

import { withWorkspaceExecution } from "#execution";
import { CommandDispatcher } from "#sync";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "sync/push": Effect.fn("Rpc.Sync.push")(function* ({ commands }) {
    const commandDispatcher = yield* CommandDispatcher;

    return yield* Effect.forEach(
      commands,
      Effect.fnUntraced(function* (envelope) {
        const { commandId } = envelope;

        const exit = yield* Effect.exit(
          // oxlint-disable-next-line recount/no-raw-command-dispatch -- The push handler applies each pushed Command on its own.
          commandDispatcher.dispatch(envelope)
        );

        if (Exit.isSuccess(exit)) {
          return exit.value === "Applied"
            ? CommandOutcome.cases.Applied.make({ commandId })
            : CommandOutcome.cases.Duplicate.make({ commandId });
        }

        const maybeError = Cause.findErrorOption(exit.cause);

        if (Option.isNone(maybeError)) {
          yield* ErrorReporter.report(exit.cause);
          yield* Effect.logError(
            "Sync Command failed unexpectedly",
            exit.cause
          ).pipe(
            Effect.annotateLogs({
              commandId,
              commandTag: envelope.command._tag,
            })
          );

          return CommandOutcome.cases.Failed.make({
            commandId,
            reason: "internal",
          });
        }

        const error = maybeError.value;

        if (Schema.is(WorkspaceAccessDeniedError)(error)) {
          return yield* Effect.die(error);
        }

        if (Schema.is(CommandConflictError)(error)) {
          return CommandOutcome.cases.Failed.make({
            commandId,
            reason: "conflict",
          });
        }

        return CommandOutcome.cases.Rejected.make({ commandId, error });
      }),
      { concurrency: 1 }
    );
  }, withWorkspaceExecution),
});
