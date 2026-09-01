import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export class ProjectNotFoundError extends Schema.TaggedError<ProjectNotFoundError>()(
  "project/ProjectNotFoundError",
  { projectId: ProjectId }
) {}
