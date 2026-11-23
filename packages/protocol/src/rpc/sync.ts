import { SyncCommand } from "@recount/domain/sync";
import { CommandId, commandRejections } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const rejections = SyncCommand.members.flatMap(commandRejections);

export const CommandOutcome = Schema.TaggedUnion({
  Applied: { commandId: CommandId },
  Duplicate: { commandId: CommandId },
  Rejected: {
    commandId: CommandId,
    error: Schema.Union([...new Set(rejections)]),
  },
});

export type CommandOutcome = typeof CommandOutcome.Type;

/**
 * The one write path for Workspace data. Each Command runs in its own transaction, in order, so a
 * rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({ commands: Schema.Array(SyncCommand) }),
    success: Schema.Array(CommandOutcome),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
