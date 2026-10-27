import { ClientName } from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
import { IntegrationProvider } from "@recount/kernel";
import type { Effect } from "effect";
import { Schema } from "effect";

import type { ApiKeyCredentials } from "./api-key-credentials.ts";

export class ProviderError extends Schema.TaggedError<ProviderError>()(
  "integrations/ProviderError",
  {
    provider: IntegrationProvider,
    cause: Schema.Unknown,
  }
) {}

/** Server-only contract implemented by each external integration provider. */
export interface ProviderShape {
  readonly validateCredentials: (
    credentials: ApiKeyCredentials
  ) => Effect.Effect<void, ProviderError>;
  readonly listProjects: (
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ExternalProjectCatalog, ProviderError>;
}

const ExternalClient = Schema.Struct({
  id: ClientIntegration.fields.externalClientId,
  name: ClientName,
});

export type ExternalClient = typeof ExternalClient.Type;

const ExternalProject = Schema.Struct({
  id: ProjectIntegration.fields.externalProjectId,
  name: Project.fields.name,
  color: Schema.NullOr(Project.fields.color),
  summary: Project.fields.summary,
  client: Schema.NullOr(ExternalClient),
});

type ExternalProject = typeof ExternalProject.Type;

export const ExternalProjectCatalog = Schema.Struct({
  externalScopeId: ProjectIntegration.fields.externalScopeId,
  projects: Schema.Array(ExternalProject),
});

export type ExternalProjectCatalog = typeof ExternalProjectCatalog.Type;
