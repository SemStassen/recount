import { Spend } from "@recount/domain/spend";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcSpendAllocation = Schema.Struct({
  spend: Spend,
  shares: Schema.Array(
    Schema.Struct({ projectId: ProjectId, amount: Schema.BigDecimal })
  ),
}).annotate({ identifier: "RpcSpendAllocation" });

export class SpendRpcs extends RpcGroup.make(
  Rpc.make("spend/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcSpendAllocation),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
