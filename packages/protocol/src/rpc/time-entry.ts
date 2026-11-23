import { TimeEntry } from "@recount/domain/time-entry";
import { TimeRange } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcTimeEntry = TimeEntry.annotate({ identifier: "RpcTimeEntry" });

export class TimeEntryRpcs extends RpcGroup.make(
  /** Lists the Time Entries that overlap [start, end). */
  Rpc.make("time-entry/list", {
    payload: TimeRange,
    success: Schema.Array(RpcTimeEntry),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
