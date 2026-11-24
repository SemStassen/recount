import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc";
import { Effect, Result } from "effect";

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
          // oxlint-disable-next-line recount/no-raw-command-dispatch -- The push handler applies each pushed Command on its own.
          commandDispatcher.dispatch(envelope)
        );

        return Result.match(result, {
          onSuccess: (receipt) =>
            receipt === "Applied"
              ? CommandOutcome.cases.Applied.make({ commandId })
              : CommandOutcome.cases.Duplicate.make({ commandId }),
          onFailure: (error) =>
            CommandOutcome.cases.Rejected.make({ commandId, error }),
        });
      }),
      { concurrency: 1 }
    );
  }, withWorkspaceExecution),
});
