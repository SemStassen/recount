import { WorkspaceCommand, WorkspaceCommandError } from "@recount/domain/sync";
import { CommandId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

/** What the server did with one pushed Command. */
export const CommandOutcome = Schema.Union([
  Schema.TaggedStruct("Accepted", { commandId: CommandId, seq: Schema.Int }),
  Schema.TaggedStruct("Duplicate", { commandId: CommandId, seq: Schema.Int }),
  Schema.TaggedStruct("Rejected", {
    commandId: CommandId,
    error: WorkspaceCommandError,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type CommandOutcome = typeof CommandOutcome.Type;

/**
 * The one write path for Workspace data. Each Command runs in its own transaction, in order, so a
 * rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("v1/sync/push", {
    payload: Schema.Struct({ commands: Schema.Array(WorkspaceCommand) }),
    success: Schema.Array(CommandOutcome),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
