import { SyncCommand, SyncCommandEnvelope } from "@recount/domain/sync";
import { CommandId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const syncCommandRejections = SyncCommand.members.flatMap(({ error }) => [
  ...error.members,
]);

export const CommandOutcome = Schema.TaggedUnion({
  Applied: { commandId: CommandId },
  Duplicate: { commandId: CommandId },
  Rejected: {
    commandId: CommandId,
    error: Schema.Union([...new Set(syncCommandRejections)]),
  },
});

export type CommandOutcome = typeof CommandOutcome.Type;

/**
 * The one write path for Workspace data. Each Command runs in its own transaction, in order, so a
 * rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({ commands: Schema.Array(SyncCommandEnvelope) }),
    success: Schema.Array(CommandOutcome),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
