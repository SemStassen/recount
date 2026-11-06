import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc/v1";
import { CommandDispatcher } from "@recount/runtime-server/sync";
import { Effect, Result } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "v1/sync/push": Effect.fn("Rpc.Sync.push")(function* ({ commands }) {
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
