import { Client } from "@recount/domain/client";
import type {
  ExternalScope,
  ProviderCredentials,
  ProviderCredentialsRejectedError,
  ProviderUnavailableError,
  UnscopedImportCredentials,
} from "@recount/domain/connector";
import { Project } from "@recount/domain/project";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type { ExternalScopeId } from "@recount/kernel";
import type { Effect, Scope } from "effect";
import { Schema } from "effect";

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
  externalClientId: Schema.NullOr(ExternalClientId),
});

export type ExternalProject = typeof ExternalProject.Type;

type ConnectorFailure =
  | ProviderCredentialsRejectedError
  | ProviderUnavailableError;

interface ConnectorApi {
  /** Reads the external scope of the records. Opening or reading the records checks the credentials. */
  readonly getExternalScopeId: Effect.Effect<ExternalScopeId, ConnectorFailure>;
  readonly listClients: Effect.Effect<
    ReadonlyArray<ExternalClient>,
    ConnectorFailure
  >;
  readonly listProjects: Effect.Effect<
    ReadonlyArray<ExternalProject>,
    ConnectorFailure
  >;
}

export type OpenConnector<Provider extends ProviderCredentials["provider"]> = (
  credentials: Extract<ProviderCredentials, { readonly provider: Provider }>
) => Effect.Effect<ConnectorApi, ConnectorFailure, Scope.Scope>;

export interface ConnectorShape<
  Provider extends ProviderCredentials["provider"],
> {
  readonly open: OpenConnector<Provider>;
}

/** Lists the external scopes that the credentials reach. This read checks the credentials. */
export type ListExternalScopes<
  Provider extends UnscopedImportCredentials["provider"],
> = (
  credentials: Extract<
    UnscopedImportCredentials,
    { readonly provider: Provider }
  >
) => Effect.Effect<ReadonlyArray<ExternalScope>, ConnectorFailure>;

export interface ExternalScopeConnectorShape<
  Provider extends UnscopedImportCredentials["provider"],
> extends ConnectorShape<Provider> {
  readonly listExternalScopes: ListExternalScopes<Provider>;
}
