import { ProjectLink } from "@recount/domain/connector";
import { Project, ProjectNotFoundError } from "@recount/domain/project";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const ProjectView = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: ProjectLink.fields.provider,
    })
  ),
}).annotate({ identifier: "ProjectView" });

export type ProjectView = typeof ProjectView.Type;

export class ProjectRpcs extends RpcGroup.make(
  Rpc.make("project/get", {
    payload: Schema.Struct({ projectId: ProjectId }),
    success: ProjectView,
    error: ProjectNotFoundError,
  }),
  Rpc.make("project/list", {
    payload: Schema.Void,
    success: Schema.Array(ProjectView),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
