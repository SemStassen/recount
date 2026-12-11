import { TimeEntry } from "@recount/domain/time-entry";
import { AuthorizationError } from "@recount/kernel";
import * as TimeRange from "@recount/kernel/time-range";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class TimeEntryRpcs extends RpcGroup.make(
  /** Lists the Time Entries that overlap [start, end). */
  Rpc.make("time-entry/list", {
    payload: TimeRange.Schema,
    success: Schema.Array(TimeEntry),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
