import { Client } from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
  IntegrationProvider,
} from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
import type { ExternalScopeId } from "@recount/kernel";
import type { Effect, Scope } from "effect";
import { Schema } from "effect";

import type { ProviderCredentials } from "./provider-credentials.ts";

/** The Integration Provider rejected the credentials. Every other provider failure is a defect. */
export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "integrations/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

/** Reads the workspaces that the credentials of an Integration Provider reach. */
export interface ProviderApi {
  /** Lists the workspaces that the credentials reach. Opening or this read checks the credentials. */
  readonly listWorkspaces: Effect.Effect<
    ReadonlyArray<ExternalWorkspace>,
    ProviderCredentialsRejectedError
  >;
  readonly listClients: (
    externalScopeId: ExternalScopeId
  ) => Effect.Effect<
    ReadonlyArray<ExternalClient>,
    ProviderCredentialsRejectedError
  >;
  readonly listProjects: (
    externalScopeId: ExternalScopeId
  ) => Effect.Effect<
    ReadonlyArray<ExternalProject>,
    ProviderCredentialsRejectedError
  >;
}

/** Opens the provider's API with the credentials that this provider takes, for the lifetime of the scope. */
export type ProviderShape<Provider extends ProviderCredentials["provider"]> = (
  credentials: Extract<ProviderCredentials, { readonly provider: Provider }>
) => Effect.Effect<ProviderApi, ProviderCredentialsRejectedError, Scope.Scope>;

/** A workspace of the provider. Its ID is the source scope of the records in it. */
export const ExternalWorkspace = Schema.Struct({
  externalScopeId: ClientIntegration.fields.externalScopeId,
  name: Schema.String,
});

export type ExternalWorkspace = typeof ExternalWorkspace.Type;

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
