import { BillingSettings, HourlyRate } from "@recount/domain/billing";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcV1Billing = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
}).annotate({ identifier: "RpcV1Billing" });

export class BillingRpcs extends RpcGroup.make(
  Rpc.make("v1/billing/get", {
    payload: Schema.Void,
    success: RpcV1Billing,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
