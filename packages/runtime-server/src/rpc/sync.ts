import {
  AppliedPushOutcome,
  RejectedPushOutcome,
  SyncRpcs,
} from "@recount/protocol/rpc/sync";
import { Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";

export const syncRpcHandlersLayer = SyncRpcs.toLayer({
  "sync/push": Effect.fn("Rpc.Sync.push")(function* ({
    idempotencyKey,
    commands,
  }) {
    const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

    return yield* workspaceCommandDispatcher
      .dispatchSyncGroup({ idempotencyKey, commands })
      .pipe(
        Effect.map((results) => AppliedPushOutcome.make({ results })),
        Effect.catchTag("command/GroupNotAppliedError", ({ index, error }) =>
          Effect.succeed(RejectedPushOutcome.make({ index, error }))
        )
      );
  }, withWorkspaceExecution),
});
