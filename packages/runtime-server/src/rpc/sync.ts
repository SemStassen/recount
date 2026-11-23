import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc";
import { Effect, Result } from "effect";

import { CommandDispatcher } from "#sync";

import { withWorkspaceExecution } from "../execution/request-execution.ts";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "sync/push": Effect.fn("Rpc.Sync.push")(function* ({ commands }) {
    const commandDispatcher = yield* CommandDispatcher;

    return yield* Effect.forEach(
      commands,
      Effect.fnUntraced(function* (command) {
        const { commandId } = command;

        const result = yield* Effect.result(
          // oxlint-disable-next-line recount/no-raw-command-dispatch -- The push handler applies each pushed Command on its own.
          commandDispatcher.dispatch(command)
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
