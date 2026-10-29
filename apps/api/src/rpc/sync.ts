import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc/v1";
import { CommandDispatcher } from "@recount/runtime-server/sync";
import { Effect, Result } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "v1/sync/push": withWorkspaceExecution(
    Effect.fn("Rpc.Sync.push")(function* ({ commands }) {
      const commandDispatcher = yield* CommandDispatcher;

      return yield* Effect.forEach(
        commands,
        Effect.fnUntraced(function* (command) {
          const { commandId } = command;

          const result = yield* Effect.result(
            commandDispatcher.dispatch(command)
          );

          return Result.match(result, {
            onSuccess: ({ seq, isDuplicate }) =>
              isDuplicate
                ? CommandOutcome.cases.Duplicate.make({ commandId, seq })
                : CommandOutcome.cases.Accepted.make({ commandId, seq }),
            onFailure: (error) =>
              CommandOutcome.cases.Rejected.make({ commandId, error }),
          });
        }),
        { concurrency: 1 }
      );
    })
  ),
});
