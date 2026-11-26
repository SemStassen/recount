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
          return CommandOutcome.cases[result.success].make({ commandId });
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
