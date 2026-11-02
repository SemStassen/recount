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

/** The Integration Provider rejected the credentials. Every other provider failure is a defect. */
export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "integrations/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

export type ProviderShape = (credentials: ApiKeyCredentials) => {
  /** Reads the source scope of the credentials' account, which also checks the credentials. */
  readonly getExternalScopeId: Effect.Effect<
    ExternalScopeId,
    ProviderCredentialsRejectedError
  >;
  readonly readExternalRecords: Effect.Effect<
    ProviderRecords,
    ProviderCredentialsRejectedError
  >;
};

export interface ProviderRecords {
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}

export const ExternalClient = Schema.Struct({
  externalId: ClientIntegration.fields.externalClientId,
  name: Client.fields.name,
});

export type ExternalClient = typeof ExternalClient.Type;

export const ExternalProject = Schema.Struct({
  externalId: ProjectIntegration.fields.externalProjectId,
  name: Project.fields.name,
  color: Schema.NullOr(Project.fields.color),
  summary: Schema.NullOr(Project.fields.summary),
  externalClientId: Schema.NullOr(ExternalClient.fields.externalId),
});

export type ExternalProject = typeof ExternalProject.Type;
