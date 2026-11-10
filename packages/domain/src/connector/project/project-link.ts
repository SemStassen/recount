import { ExternalProjectId, ExternalScopeId, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { IntegrationProvider } from "../integration-provider.ts";

export const ProjectLink = Schema.Struct({
  projectId: ProjectId,
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
  externalProjectId: ExternalProjectId,
});

export type ProjectLink = typeof ProjectLink.Type;
