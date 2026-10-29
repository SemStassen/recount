import { ClientId, HexColor, ProjectId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ProjectNotFoundError } from "./errors.ts";
import { IntegrationProvider } from "./integration.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Project = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
  name: Schema.String,
  isBillable: Schema.Boolean,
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
