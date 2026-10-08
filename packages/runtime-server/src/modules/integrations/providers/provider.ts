import {
  IntegrationProvider,
  ProjectIntegration,
} from "@recount/modules/integrations";
import { Project } from "@recount/modules/project";
import type { Effect } from "effect";
import { Schema } from "effect";

export class ProviderError extends Schema.TaggedError<ProviderError>()(
  "integrations/ProviderError",
  {
    provider: IntegrationProvider,
    cause: Schema.Unknown,
  }
) {}

/** Server-only contract implemented by each external integration provider. */
export interface ProviderShape<Credentials> {
  readonly validateCredentials: (
    credentials: Credentials
  ) => Effect.Effect<void, ProviderError>;
  readonly listProjects: (
    credentials: Credentials
  ) => Effect.Effect<ExternalProjectCatalog, ProviderError>;
}

export const ExternalProject = Schema.Struct({
  id: ProjectIntegration.fields.externalProjectId,
  name: Project.fields.name,
  color: Schema.NullOr(Project.fields.color),
  summary: Project.fields.summary,
});

export type ExternalProject = typeof ExternalProject.Type;

export const ExternalProjectCatalog = Schema.Struct({
  externalScopeId: ProjectIntegration.fields.externalScopeId,
  projects: Schema.Array(ExternalProject),
});

export type ExternalProjectCatalog = typeof ExternalProjectCatalog.Type;
