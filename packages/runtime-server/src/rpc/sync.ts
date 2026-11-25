import {
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc/sync";
import { Effect, Result, Schema } from "effect";

import { withWorkspaceExecution } from "#execution";
import { CommandDispatcher } from "#sync";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "sync/push": Effect.fn("Rpc.Sync.push")(function* ({ commands }) {
    const commandDispatcher = yield* CommandDispatcher;

    return yield* Effect.forEach(
      commands,
      Effect.fnUntraced(function* (envelope) {
        const { commandId } = envelope;

        const result = yield* Effect.result(
          commandDispatcher.dispatch(envelope)
        );

        if (Result.isSuccess(result)) {
          if (result.success === "Conflict") {
            yield* Effect.logWarning(
              "Sync Command id conflicted with a previously logged Command"
            ).pipe(
              Effect.annotateLogs({
                commandId,
                commandTag: envelope.command._tag,
              })
            );

            return CommandOutcome.cases.Conflict.make({ commandId });
          }

          return result.success === "Applied"
            ? CommandOutcome.cases.Applied.make({ commandId })
            : CommandOutcome.cases.Duplicate.make({ commandId });
        }

        const { failure } = result;

        if (
          Schema.is(WorkspaceAccessDeniedError)(failure) ||
          Schema.is(WorkspaceBusyError)(failure)
        ) {
          return yield* failure;
        }

        return CommandOutcome.cases.Rejected.make({
          commandId,
          error: failure,
        });
      }),
      { concurrency: 1 }
    );
  }, withWorkspaceExecution),
});
