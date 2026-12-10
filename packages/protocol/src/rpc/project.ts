import { IntegrationProvider } from "@recount/domain/connector";
import { Project, ProjectNotFoundError } from "@recount/domain/project";
import { AuthorizationError, ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const ProjectView = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: IntegrationProvider,
    })
  ),
}).annotate({ identifier: "ProjectView" });

export type ProjectView = typeof ProjectView.Type;

export class ProjectRpcs extends RpcGroup.make(
  Rpc.make("project/get", {
    payload: Schema.Struct({ id: ProjectId }),
    success: ProjectView,
    error: Schema.Union([AuthorizationError, ProjectNotFoundError]),
  }),
  Rpc.make("project/list", {
    payload: Schema.Void,
    success: Schema.Array(ProjectView),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
