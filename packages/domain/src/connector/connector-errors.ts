import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { IntegrationProvider } from "./integration-provider.ts";

export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "connector/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

export class ProjectAlreadyLinkedError extends Schema.TaggedError<ProjectAlreadyLinkedError>()(
  "connector/ProjectAlreadyLinkedError",
  { projectId: ProjectId }
) {}

/** Names the Project that holds the external project. */
export class ExternalProjectAlreadyLinkedError extends Schema.TaggedError<ExternalProjectAlreadyLinkedError>()(
  "connector/ExternalProjectAlreadyLinkedError",
  { projectId: ProjectId }
) {}
