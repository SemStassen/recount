import { ClientId, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export class ProjectNotFoundError extends Schema.TaggedError<ProjectNotFoundError>()(
  "project/ProjectNotFoundError",
  { projectId: ProjectId }
) {}

export class ClientNotAssignableError extends Schema.TaggedError<ClientNotAssignableError>()(
  "project/ClientNotAssignableError",
  { clientId: ClientId }
) {}
