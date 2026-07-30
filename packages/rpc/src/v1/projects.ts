import { NonEmptyTrimmedString, ProjectId, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc } from "effect/unstable/rpc";

import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  UnauthorizedError,
} from "./errors";

export type Project = typeof Project.Type;
export const Project = Schema.Struct({
  id: ProjectId,
  workspaceId: WorkspaceId,
  name: NonEmptyTrimmedString,
  isBillable: Schema.Boolean,
}).annotate({ identifier: "RpcV1Project" });

export type CreateProjectPayload = typeof CreateProjectPayload.Type;
export const CreateProjectPayload = Schema.Struct({
  projectId: Schema.optionalKey(ProjectId),
  name: NonEmptyTrimmedString,
  isBillable: Schema.optionalKey(Schema.Boolean),
});

export const CreateProject = Rpc.make("v1/projects/create", {
  payload: CreateProjectPayload,
  success: Project,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    ProjectAlreadyExistsError,
  ]),
});

export type UpdateProjectPayload = typeof UpdateProjectPayload.Type;
export const UpdateProjectPayload = Schema.Struct({
  projectId: ProjectId,
  patch: Schema.Struct({
    name: Schema.optionalKey(NonEmptyTrimmedString),
    isBillable: Schema.optionalKey(Schema.Boolean),
  }),
});

export const UpdateProject = Rpc.make("v1/projects/update", {
  payload: UpdateProjectPayload,
  success: Project,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    ProjectNotFoundError,
  ]),
});
