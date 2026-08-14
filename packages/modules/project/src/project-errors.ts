import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export class ProjectAlreadyExistsError extends Schema.TaggedError<ProjectAlreadyExistsError>()(
  "project/ProjectAlreadyExistsError",
  { projectId: ProjectId }
) {}

export class ProjectNotFoundError extends Schema.TaggedError<ProjectNotFoundError>()(
  "project/ProjectNotFoundError",
  { projectId: ProjectId }
) {}
