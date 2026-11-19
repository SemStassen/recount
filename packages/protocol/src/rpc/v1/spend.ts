import { Spend } from "@recount/domain/spend";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcV1SpendAllocation = Schema.Struct({
  spend: Spend,
  shares: Schema.Array(
    Schema.Struct({ projectId: ProjectId, amount: Schema.BigDecimal })
  ),
}).annotate({ identifier: "RpcV1SpendAllocation" });

export class SpendRpcs extends RpcGroup.make(
  Rpc.make("v1/spend/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcV1SpendAllocation),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
