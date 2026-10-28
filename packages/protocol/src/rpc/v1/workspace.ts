import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { WorkspaceNotFoundError, WorkspaceSlugTakenError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Currency = Schema.String.check(Schema.isPattern(/^[A-Z]{3}$/u));

const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.String,
  slug: Slug,
  currency: Currency,
  hourlyRate: Schema.NullOr(Schema.BigDecimal),
}).annotate({ identifier: "RpcV1Workspace" });

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace/create", {
    payload: Schema.Struct({
      name: Schema.String,
      slug: Slug,
    }),
    success: Workspace,
    error: Schema.Union([
      WorkspaceSlugTakenError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace/update", {
    payload: Schema.Struct({
      name: Schema.optionalKey(Schema.String),
      currency: Schema.optionalKey(Currency),
      hourlyRate: Schema.optionalKey(Schema.NullOr(Schema.BigDecimal)),
    }),
    success: Workspace,
    error: Schema.Union([
      WorkspaceNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }).middleware(WorkspaceRpcMiddleware),
  Rpc.make("v1/workspace/list", {
    payload: Schema.Void,
    success: Schema.Array(Workspace),
    error: Schema.Union([HttpApiError.InternalServerError]),
  })
).middleware(SessionRpcMiddleware) {}
