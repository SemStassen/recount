import { BillingSettings, HourlyRate } from "@recount/domain/billing";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const BillingView = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
}).annotate({ identifier: "RpcBillingView" });

export type BillingView = typeof BillingView.Type;

export class BillingRpcs extends RpcGroup.make(
  Rpc.make("billing/get", {
    payload: Schema.Void,
    success: BillingView,
    error: Schema.Union([AuthorizationError, HttpApiError.InternalServerError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
