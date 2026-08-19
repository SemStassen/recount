import {
  NonEmptyTrimmedString,
  ProjectId,
  Slug,
  WorkspaceId,
} from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
} from "./errors.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: NonEmptyTrimmedString,
  slug: Slug,
}).annotate({ identifier: "RpcV1Workspace" });

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace/create", {
    payload: Schema.Struct({
      name: NonEmptyTrimmedString,
      slug: Slug,
    }),
    success: Workspace,
    error: Schema.Union([BadRequestError, InternalServerError]),
  })
).middleware(SessionRpcMiddleware) {}
