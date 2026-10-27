import { ExternalProjectId, ExternalScopeId, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { IntegrationProvider } from "../integration-provider.ts";

export const ProjectIntegration = Schema.Struct({
  projectId: ProjectId,
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
  externalProjectId: ExternalProjectId,
});

export type ProjectIntegration = typeof ProjectIntegration.Type;
