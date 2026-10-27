import {
  ExternalProjectId,
  ExternalScopeId,
  IntegrationProvider,
  ProjectId,
} from "@recount/kernel";
import { Schema } from "effect";

export const ProjectIntegration = Schema.Struct({
  projectId: ProjectId,
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
  externalProjectId: ExternalProjectId,
});

export type ProjectIntegration = typeof ProjectIntegration.Type;
