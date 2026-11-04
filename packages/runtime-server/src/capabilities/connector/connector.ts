import { Client } from "@recount/domain/client";
import { IntegrationProvider } from "@recount/domain/connector";
import { Project } from "@recount/domain/project";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type { ExternalScopeId } from "@recount/kernel";
import type { Effect, Scope } from "effect";
import { Schema } from "effect";

import type {
  ExternalScopeListCredentials,
  ProviderCredentials,
} from "./provider-credentials.ts";

/** The Integration Provider rejected the credentials. Every other provider failure is a defect. */
export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "connector/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

/** Reads the records in one external scope of an Integration Provider. */
interface ConnectorApi {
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
export type OpenConnector<Provider extends ProviderCredentials["provider"]> = (
  credentials: Extract<ProviderCredentials, { readonly provider: Provider }>
) => Effect.Effect<ConnectorApi, ProviderCredentialsRejectedError, Scope.Scope>;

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

export interface ConnectorShape<
  Provider extends ProviderCredentials["provider"],
> {
  readonly open: OpenConnector<Provider>;
}

/** The connector of an Integration Provider whose credentials reach several external scopes. */
export interface ExternalScopeConnectorShape<
  Provider extends ExternalScopeListCredentials["provider"],
> extends ConnectorShape<Provider> {
  readonly listExternalScopes: ListExternalScopes<Provider>;
}

/** An external scope that credentials reach, for sources whose credentials reach several, such as a Toggl workspace. */
export interface ExternalScope {
  readonly externalScopeId: ExternalScopeId;
  readonly name: string;
}

export const ExternalClient = Schema.Struct({
  externalId: ExternalClientId,
  name: Client.fields.name,
});

export type ExternalClient = typeof ExternalClient.Type;

export const ExternalProject = Schema.Struct({
  externalId: ExternalProjectId,
  name: Project.fields.name,
  color: Schema.NullOr(Project.fields.color),
  summary: Schema.NullOr(Project.fields.summary),
  externalClientId: Schema.NullOr(ExternalClient.fields.externalId),
});

export type ExternalProject = typeof ExternalProject.Type;
