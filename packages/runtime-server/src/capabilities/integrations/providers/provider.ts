import { Client } from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
  IntegrationProvider,
} from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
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

/** Reads the source scope of the credentials' account, which also checks the credentials. */
export type ProviderShape = (credentials: ApiKeyCredentials) => {
  /** Reads the source scope of the credentials' account, which also checks the credentials. */
  readonly getExternalScopeId: Effect.Effect<ExternalScopeId, ProviderError>;
  readonly listClients: Effect.Effect<
    ReadonlyArray<ExternalClient>,
    ProviderError
  >;
  readonly listProjects: Effect.Effect<
    ReadonlyArray<ExternalProject>,
    ProviderError
  >;
};

export const ExternalClient = Schema.Struct({
  id: ClientIntegration.fields.externalClientId,
  name: Client.fields.name,
});

export type ExternalClient = typeof ExternalClient.Type;

export const ExternalProject = Schema.Struct({
  id: ProjectIntegration.fields.externalProjectId,
  name: Project.fields.name,
  color: Schema.NullOr(Project.fields.color),
  summary: Schema.NullOr(Project.fields.summary),
  clientId: Schema.NullOr(ExternalClient.fields.id),
});

export type ExternalProject = typeof ExternalProject.Type;

export interface ExternalRecords {
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}
