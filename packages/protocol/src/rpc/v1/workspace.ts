import { NonEmptyTrimmedString, Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import {
  BadRequestError,
  InternalServerError,
  WorkspaceNotFoundError,
} from "./errors.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: NonEmptyTrimmedString,
  slug: Slug,
}).annotate({ identifier: "RpcV1Workspace" });

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace/get-by-id", {
    payload: Schema.Struct({ workspaceId: WorkspaceId }),
    success: Workspace,
    error: Schema.Union([InternalServerError, WorkspaceNotFoundError]),
  }),
  Rpc.make("v1/workspace/list", {
    payload: Schema.Null,
    success: Schema.Array(Workspace),
    error: Schema.Union([InternalServerError]),
  }),
  Rpc.make("v1/workspace/create", {
    payload: Schema.Struct({
      name: NonEmptyTrimmedString,
      slug: Slug,
    }),
    success: Workspace,
    error: Schema.Union([BadRequestError, InternalServerError]),
  })
).middleware(SessionRpcMiddleware) {}
