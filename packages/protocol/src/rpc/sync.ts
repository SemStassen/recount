import {
  WorkspaceCommand,
  WorkspaceCommandEnvelope,
} from "@recount/domain/sync";
import { CommandId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const workspaceCommandRejections = WorkspaceCommand.members.flatMap(
  ({ error }) => [...error.members]
);

/**
 * `result` is the Command's success, encoded, and `null` for a Command that returns nothing. A
 * Command delivered again gets the result of its first delivery.
 */
export const CommandOutcome = Schema.TaggedUnion({
  Applied: { commandId: CommandId, result: Schema.Json },
  Rejected: {
    commandId: CommandId,
    error: Schema.Union([...new Set(workspaceCommandRejections)]),
  },
});

export type CommandOutcome = typeof CommandOutcome.Type;

/**
 * The one write path for Workspace data. Each Command runs in its own transaction, in order, so a
 * rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({
      commands: Schema.Array(WorkspaceCommandEnvelope),
    }),
    success: Schema.Array(CommandOutcome),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
