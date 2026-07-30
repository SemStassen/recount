import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export class ProjectAlreadyExistsError extends Schema.TaggedErrorClass<ProjectAlreadyExistsError>()(
  "project/ProjectAlreadyExistsError",
  { projectId: ProjectId }
) {}

export class ProjectNotFoundError extends Schema.TaggedErrorClass<ProjectNotFoundError>()(
  "project/ProjectNotFoundError",
  { projectId: ProjectId }
) {}
