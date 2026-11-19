import { ProjectLink } from "@recount/domain/connector";
import { Project } from "@recount/domain/project";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ProjectNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const ProjectView = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: ProjectLink.fields.provider,
    })
  ),
}).annotate({ identifier: "RpcV1ProjectView" });

export type ProjectView = typeof ProjectView.Type;

export class ProjectRpcs extends RpcGroup.make(
  Rpc.make("v1/project/get", {
    payload: Schema.Struct({ id: ProjectId }),
    success: ProjectView,
    error: Schema.Union([
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/list", {
    payload: Schema.Void,
    success: Schema.Array(ProjectView),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
