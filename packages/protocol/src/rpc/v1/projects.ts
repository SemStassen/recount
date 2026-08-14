import { NonEmptyTrimmedString, ProjectId, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Project = Schema.Struct({
  id: ProjectId,
  workspaceId: WorkspaceId,
  name: NonEmptyTrimmedString,
  isBillable: Schema.Boolean,
}).annotate({ identifier: "RpcV1Project" });

export class ProjectsRpcs extends RpcGroup.make(
  Rpc.make("v1/projects/create", {
    payload: Schema.Struct({
      id: ProjectId,
      name: NonEmptyTrimmedString,
      isBillable: Schema.optionalKey(Schema.Boolean),
    }),
    success: Project,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      ProjectAlreadyExistsError,
    ]),
  }),
  Rpc.make("v1/projects/update", {
    payload: Schema.Struct({
      projectId: ProjectId,
      patch: Schema.Struct({
        name: Schema.optionalKey(NonEmptyTrimmedString),
        isBillable: Schema.optionalKey(Schema.Boolean),
      }),
    }),
    success: Project,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      ProjectNotFoundError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
