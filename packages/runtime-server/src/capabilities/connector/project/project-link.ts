import { IntegrationProvider } from "@recount/domain/connector";
import { ExternalProjectId, ExternalScopeId, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export const ProjectLink = Schema.Struct({
  projectId: ProjectId,
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
  externalProjectId: ExternalProjectId,
});

export type ProjectLink = typeof ProjectLink.Type;
