import {
  CommandConflictError,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc/sync";
import { Effect, Result, Schema } from "effect";

import { CommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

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
          return CommandOutcome.cases.Applied.make({ commandId });
        }

        const { failure } = result;

        if (Schema.is(CommandConflictError)(failure)) {
          return CommandOutcome.cases.Conflict.make({ commandId });
        }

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
