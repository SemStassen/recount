import { CommandConflictError } from "@recount/kernel";
import {
  makeAppliedOutcome,
  SyncRpcs,
  UnappliedOutcome,
} from "@recount/protocol/rpc/sync";
import { Array, Effect, Schema } from "effect";

import { CommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "sync/push": Effect.fn("Rpc.Sync.push")(function* ({ groups }) {
    const commandDispatcher = yield* CommandDispatcher;

    const outcomes = yield* Effect.forEach(
      groups,
      (group) =>
        commandDispatcher.dispatchGroup(group).pipe(
          Effect.map((results) =>
            Array.zipWith(group, results, ({ commandId, command }, result) =>
              makeAppliedOutcome(command._tag, commandId, result)
            )
          ),
          Effect.catchTag("command/GroupNotAppliedError", (stopped) =>
            Effect.succeed(
              Array.map(group, ({ commandId }) => {
                if (commandId !== stopped.commandId) {
                  return UnappliedOutcome.cases.NotApplied.make({ commandId });
                }

                if (Schema.is(CommandConflictError)(stopped.error)) {
                  return UnappliedOutcome.cases.Conflict.make({ commandId });
                }

                return UnappliedOutcome.cases.Rejected.make({
                  commandId,
                  error: stopped.error,
                });
              })
            )
          )
        ),
      { concurrency: 1 }
    );

    return outcomes.flat();
  }, withWorkspaceExecution),
});
