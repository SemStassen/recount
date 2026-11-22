import { ProjectBurn } from "@recount/domain/budget";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcProjectBurn = ProjectBurn.annotate({
  identifier: "RpcProjectBurn",
});

export class BudgetRpcs extends RpcGroup.make(
  Rpc.make("budget/list-project-burns", {
    payload: Schema.Void,
    success: Schema.Array(RpcProjectBurn),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
