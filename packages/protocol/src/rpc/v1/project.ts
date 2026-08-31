import { ProjectId } from "@recount/kernel";
import * as S from "effect/Schema";
import { HttpApiError } from "effect/unstable/httpapi";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import { ProjectNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Project = S.Struct({
  id: ProjectId,
  name: S.String,
  isBillable: S.Boolean,
}).annotate({ identifier: "RpcV1Project" });

export class ProjectRpcs extends RpcGroup.make(
  Rpc.make("v1/project/create", {
    payload: S.Struct({
      id: S.optionalKey(ProjectId),
      name: S.String,
      isBillable: S.optionalKey(S.Boolean),
    }),
    success: Project,
    error: S.Union([HttpApiError.BadRequest, HttpApiError.InternalServerError]),
  }),
  Rpc.make("v1/project/update", {
    payload: S.Struct({
      id: ProjectId,
      patch: S.Struct({
        name: S.optionalKey(S.String),
        isBillable: S.optionalKey(S.Boolean),
      }),
    }),
    success: Project,
    error: S.Union([
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/delete", {
    payload: S.Struct({ id: ProjectId }),
    success: S.Void,
    error: S.Union([
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/list", {
    payload: S.Void,
    success: S.Array(Project),
    error: S.Union([HttpApiError.BadRequest, HttpApiError.InternalServerError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
