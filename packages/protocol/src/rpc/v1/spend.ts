import {
  CalendarDate,
  ProjectId,
  SpendId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const SpendTarget = Schema.Union([
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]);

const Spend = Schema.Struct({
  id: SpendId,
  target: SpendTarget,
  period: Schema.Struct({
    firstDay: CalendarDate,
    lastDay: CalendarDate,
  }),
  amount: Schema.BigDecimal,
  vendor: Schema.String,
  notes: Schema.String,
}).annotate({ identifier: "RpcV1Spend" });

const SpendAllocation = Schema.Struct({
  spend: Spend,
  shares: Schema.Array(
    Schema.Struct({ projectId: ProjectId, amount: Schema.BigDecimal })
  ),
}).annotate({ identifier: "RpcV1SpendAllocation" });

export class SpendRpcs extends RpcGroup.make(
  /** Latest period first. */
  Rpc.make("v1/spend/list", {
    payload: Schema.Void,
    success: Schema.Array(SpendAllocation),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
