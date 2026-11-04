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

import type {
  ExternalScopeListCredentials,
  ProviderCredentials,
} from "./provider-credentials.ts";

/** The Integration Provider rejected the credentials. Every other provider failure is a defect. */
export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "integrations/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

/** Reads the records in one external scope of an Integration Provider. */
interface ProviderApi {
  /** Reads the external scope of the records. Opening or reading the records checks the credentials. */
  readonly getExternalScopeId: Effect.Effect<
    ExternalScopeId,
    ProviderCredentialsRejectedError
  >;
  readonly listClients: Effect.Effect<
    ReadonlyArray<ExternalClient>,
    ProviderCredentialsRejectedError
  >;
  readonly listProjects: Effect.Effect<
    ReadonlyArray<ExternalProject>,
    ProviderCredentialsRejectedError
  >;
}

/** Opens the provider's API for the lifetime of the scope. */
export type OpenProvider<Provider extends ProviderCredentials["provider"]> = (
  credentials: Extract<ProviderCredentials, { readonly provider: Provider }>
) => Effect.Effect<ProviderApi, ProviderCredentialsRejectedError, Scope.Scope>;

/** Lists the external scopes that the credentials reach. This read checks the credentials. */
export type ListExternalScopes<
  Provider extends ExternalScopeListCredentials["provider"],
> = (
  credentials: Extract<
    ExternalScopeListCredentials,
    { readonly provider: Provider }
  >
) => Effect.Effect<
  ReadonlyArray<ExternalScope>,
  ProviderCredentialsRejectedError
>;

/** What an Integration Provider can do with the credentials that it takes. */
export interface ProviderShape<
  Provider extends ProviderCredentials["provider"],
> {
  readonly open: OpenProvider<Provider>;
}

/** What an Integration Provider whose credentials reach several external scopes can do. */
export interface ExternalScopeProviderShape<
  Provider extends ExternalScopeListCredentials["provider"],
> extends ProviderShape<Provider> {
  readonly listExternalScopes: ListExternalScopes<Provider>;
}

/** An external scope that credentials reach, for sources whose credentials reach several, such as a Toggl workspace. */
export interface ExternalScope {
  readonly externalScopeId: ExternalScopeId;
  readonly name: string;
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
