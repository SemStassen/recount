import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import { WorkspaceSlugReservedError } from "./errors.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.String,
  slug: Slug,
}).annotate({ identifier: "RpcV1Workspace" });

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace/create", {
    payload: Schema.Struct({
      name: Schema.String,
      slug: Slug,
    }),
    success: Workspace,
    error: Schema.Union([
      WorkspaceSlugReservedError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace/list", {
    payload: Schema.Null,
    success: Schema.Array(Workspace),
    error: Schema.Union([HttpApiError.InternalServerError]),
  })
).middleware(SessionRpcMiddleware) {}
