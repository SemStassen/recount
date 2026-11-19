import { TimeEntry } from "@recount/domain/time-entry";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcV1TimeEntry = TimeEntry.annotate({ identifier: "RpcV1TimeEntry" });

export class TimeEntryRpcs extends RpcGroup.make(
  /** Lists the Time Entries that overlap [start, end). */
  Rpc.make("v1/time-entry/list", {
    payload: Schema.Struct({
      start: Schema.DateTimeUtc,
      end: Schema.DateTimeUtc,
    }),
    success: Schema.Array(RpcV1TimeEntry),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
