import { Workspace } from "@recount/domain/workspace";
import { HttpUrlString, Slug } from "@recount/kernel";
import { Schema, Struct } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { WorkspaceSlugTakenError } from "./errors.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

export const WorkspaceView = Schema.Struct({
  ...Struct.omit(Workspace.fields, ["logoFileId"]),
  logoUrl: Schema.NullOr(HttpUrlString),
}).annotate({ identifier: "RpcWorkspaceView" });

export type WorkspaceView = typeof WorkspaceView.Type;

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("workspace/create", {
    payload: Schema.Struct({
      name: Workspace.fields.name,
      slug: Slug,
      timeZone: Schema.TimeZoneNamed,
    }),
    success: WorkspaceView,
    error: Schema.Union([
      WorkspaceSlugTakenError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("workspace/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceView),
    error: Schema.Union([HttpApiError.InternalServerError]),
  })
).middleware(SessionRpcMiddleware) {}
