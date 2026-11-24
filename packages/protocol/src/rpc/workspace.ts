import { CreateWorkspaceCommand, Workspace } from "@recount/domain/workspace";
import { HttpUrlString } from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export const WorkspaceView = Schema.Struct({
  ...Struct.omit(Workspace.fields, ["logoFileId"]),
  logoUrl: Schema.NullOr(HttpUrlString),
}).annotate({ identifier: "WorkspaceView" });

export type WorkspaceView = typeof WorkspaceView.Type;

export class WorkspaceRpcs extends RpcGroup.make(
  Rpc.make("workspace/create", {
    payload: Schema.Struct(
      Struct.omit(CreateWorkspaceCommand.fields.input.fields, ["id"])
    ),
    success: WorkspaceView,
    error: Schema.Union(CreateWorkspaceCommand.rejections),
  }),
  Rpc.make("workspace/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceView),
  })
).middleware(SessionRpcMiddleware) {}
