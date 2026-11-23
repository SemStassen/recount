import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
import { HttpUrlString } from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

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
      slug: Workspace.fields.slug,
      timeZone: Workspace.fields.timeZone,
    }),
    success: WorkspaceView,
    error: WorkspaceSlugTakenError,
  }),
  Rpc.make("workspace/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceView),
  })
).middleware(SessionRpcMiddleware) {}
