import {
  makeAppliedOutcome,
  NotAppliedOutcome,
  RejectedOutcome,
  SyncRpcs,
} from "@recount/protocol/rpc/sync";
import { Array, Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "sync/push": Effect.fn("Rpc.Sync.push")(function* ({ commands }) {
    const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

    return yield* workspaceCommandDispatcher.dispatchSyncGroup(commands).pipe(
      Effect.map((results) =>
        Array.zipWith(commands, results, ({ commandId, command }, result) =>
          makeAppliedOutcome(command._tag, commandId, result)
        )
      ),
      Effect.catchTag("command/GroupNotAppliedError", (stopped) =>
        Effect.succeed(
          Array.map(commands, ({ commandId }) => {
            if (commandId === stopped.commandId) {
              return RejectedOutcome.make({ commandId, error: stopped.error });
            }

            return NotAppliedOutcome.make({ commandId });
          })
        )
      )
    );
  }, withWorkspaceExecution),
});
