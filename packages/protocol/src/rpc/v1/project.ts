import { ClientId, HexColor, ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  ClientNotAssignableError,
  ClientNotFoundError,
  ProjectInUseError,
  ProjectNotFoundError,
} from "./errors.ts";
import { IntegrationProvider } from "./integration.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Project = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
  name: Schema.String,
  isBillable: Schema.Boolean,
  hourlyRate: Schema.NullOr(Schema.BigDecimal),
  color: HexColor,
  summary: Schema.String,
  archivedAt: Schema.NullOr(Schema.DateTimeUtc),
}).annotate({ identifier: "RpcV1Project" });

const ProjectView = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: IntegrationProvider,
    })
  ),
}).annotate({ identifier: "RpcV1ProjectView" });

export class ProjectRpcs extends RpcGroup.make(
  Rpc.make("v1/project/create", {
    payload: Schema.Struct({
      id: Schema.optionalKey(ProjectId),
      clientId: Schema.optionalKey(Schema.NullOr(ClientId)),
      name: Schema.String,
      isBillable: Schema.optionalKey(Schema.Boolean),
      color: Schema.optionalKey(HexColor),
      summary: Schema.optionalKey(Schema.String),
    }),
    success: Project,
    error: Schema.Union([
      ClientNotFoundError,
      ClientNotAssignableError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/update", {
    payload: Schema.Struct({
      id: ProjectId,
      patch: Schema.Struct({
        clientId: Schema.optionalKey(Schema.NullOr(ClientId)),
        name: Schema.optionalKey(Schema.String),
        isBillable: Schema.optionalKey(Schema.Boolean),
        hourlyRate: Schema.optionalKey(Schema.NullOr(Schema.BigDecimal)),
        color: Schema.optionalKey(HexColor),
        summary: Schema.optionalKey(Schema.String),
      }),
    }),
    success: Project,
    error: Schema.Union([
      ClientNotFoundError,
      ClientNotAssignableError,
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/archive", {
    payload: Schema.Struct({ id: ProjectId }),
    success: Project,
    error: Schema.Union([
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/unarchive", {
    payload: Schema.Struct({ id: ProjectId }),
    success: Project,
    error: Schema.Union([
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/project/delete", {
    payload: Schema.Struct({ id: ProjectId }),
    success: Schema.Void,
    error: Schema.Union([
      ProjectInUseError,
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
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
