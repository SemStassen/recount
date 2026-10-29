import { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  ProjectNotFoundError,
  WorkspaceMemberNotFoundError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Currency = Schema.String.check(Schema.isPattern(/^[A-Z]{3}$/u));

const HourlyRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
]);

const HourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  amount: Schema.BigDecimal,
}).annotate({ identifier: "RpcV1HourlyRate" });

const BillingSettings = Schema.Struct({
  currency: Currency,
}).annotate({ identifier: "RpcV1BillingSettings" });

export class BillingRpcs extends RpcGroup.make(
  Rpc.make("v1/billing/get", {
    payload: Schema.Void,
    success: Schema.Struct({
      settings: BillingSettings,
      hourlyRates: Schema.Array(HourlyRate),
    }),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/billing/set-hourly-rate", {
    payload: Schema.Struct({
      target: HourlyRateTarget,
      amount: Schema.NullOr(Schema.BigDecimal),
    }),
    success: Schema.NullOr(HourlyRate),
    error: Schema.Union([
      ProjectNotFoundError,
      WorkspaceMemberNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/billing/update-settings", {
    payload: Schema.Struct({
      currency: Schema.optionalKey(Currency),
    }),
    success: BillingSettings,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
