import { SyncCommand } from "@recount/domain/sync";
import { CommandId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

type Rejection = (typeof SyncCommand.members)[number]["rejects"][number];

const rejections = SyncCommand.members.flatMap(
  (command): ReadonlyArray<Rejection> => command.rejects
);

export const CommandOutcome = Schema.Union([
  Schema.TaggedStruct("Applied", { commandId: CommandId }),
  Schema.TaggedStruct("Duplicate", { commandId: CommandId }),
  Schema.TaggedStruct("Rejected", {
    commandId: CommandId,
    error: Schema.Union([...new Set(rejections)]),
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type CommandOutcome = typeof CommandOutcome.Type;

/**
 * The one write path for Workspace data. Each Command runs in its own transaction, in order, so a
 * rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("v1/sync/push", {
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
