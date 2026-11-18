import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(Schema.BigDecimal),
  time: Schema.Struct({
    duration: Schema.DurationFromMillis,
    atHourlyRate: Schema.BigDecimal,
  }),
  spend: Schema.Struct({
    exact: Schema.BigDecimal,
    estimated: Schema.BigDecimal,
  }),
}).annotate({ identifier: "RpcV1ProjectBurn" });

export class BudgetRpcs extends RpcGroup.make(
  Rpc.make("v1/budget/list-project-burns", {
    payload: Schema.Void,
    success: Schema.Array(ProjectBurn),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
