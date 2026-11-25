import { SyncCommand, SyncCommandEnvelope } from "@recount/domain/sync";
import {
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { makeCommandOutcome } from "@recount/sync/contract";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const CommandOutcome = makeCommandOutcome(SyncCommand.members);

export type CommandOutcome = typeof CommandOutcome.Type;

/**
 * The one write path for synced Workspace data. Each Sync Command runs in its own transaction, in
 * order, so a rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({
      commands: Schema.Array(SyncCommandEnvelope).check(
        Schema.isMaxLength(100)
      ),
    }),
    success: Schema.Array(CommandOutcome),
    error: Schema.Union([WorkspaceAccessDeniedError, WorkspaceBusyError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
