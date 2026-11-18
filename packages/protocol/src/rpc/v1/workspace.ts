import { HttpUrlString, Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { WorkspaceSlugTakenError } from "./errors.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.String,
  slug: Slug,
  logoUrl: Schema.NullOr(HttpUrlString),
  timeZone: Schema.TimeZoneNamed,
}).annotate({ identifier: "RpcV1Workspace" });

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace/create", {
    payload: Schema.Struct({
      name: Schema.String,
      slug: Slug,
      timeZone: Schema.TimeZoneNamed,
    }),
    success: Workspace,
    error: Schema.Union([
      WorkspaceSlugTakenError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace/list", {
    payload: Schema.Void,
    success: Schema.Array(Workspace),
    error: Schema.Union([HttpApiError.InternalServerError]),
  })
).middleware(SessionRpcMiddleware) {}
