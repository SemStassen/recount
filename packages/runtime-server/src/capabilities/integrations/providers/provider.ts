import { ClientName } from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
import { IntegrationProvider } from "@recount/kernel";
import type { ExternalScopeId } from "@recount/kernel";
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
  /** Reads the source scope of the credentials' account, which also checks the credentials. */
  readonly getExternalScopeId: (
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ExternalScopeId, ProviderError>;
  readonly listClients: (
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ReadonlyArray<ExternalClient>, ProviderError>;
  readonly listProjects: (
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ReadonlyArray<ExternalProject>, ProviderError>;
}

export const ExternalClient = Schema.Struct({
  id: ClientIntegration.fields.externalClientId,
  name: ClientName,
});

export type ExternalClient = typeof ExternalClient.Type;

export const ExternalProject = Schema.Struct({
  id: ProjectIntegration.fields.externalProjectId,
  name: Project.fields.name,
  color: Schema.NullOr(Project.fields.color),
  summary: Project.fields.summary,
  clientId: Schema.NullOr(ClientIntegration.fields.externalClientId),
});

export type ExternalProject = typeof ExternalProject.Type;
