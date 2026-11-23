import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { IntegrationNotFoundError } from "@recount/domain/integration";
import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
  IntegrationId,
  ProjectId,
  AuthorizationError,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const ImportSourceCredentials = Schema.Union([
  Schema.Struct({
    provider: Schema.Literal("float"),
    secrets: Schema.Struct({
      apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
  }),
  Schema.Struct({
    provider: Schema.Literal("early"),
    secrets: Schema.Struct({
      apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
      apiSecret: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
  }),
  Schema.Struct({
    provider: Schema.Literal("toggl"),
    secrets: Schema.Struct({
      apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
    externalScopeId: ExternalScopeId,
  }),
  Schema.Struct({
    provider: Schema.Literal("harvest"),
    secrets: Schema.Struct({
      accessToken: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
    externalScopeId: ExternalScopeId,
  }),
]).pipe(
  Schema.annotate({ identifier: "RpcImportSourceCredentials" }),
  Schema.toTaggedUnion("provider")
);

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

export const ExternalScopeListCredentials = Schema.Union([
  Schema.Struct({
    provider: ImportSourceCredentials.cases.toggl.fields.provider,
    secrets: ImportSourceCredentials.cases.toggl.fields.secrets,
  }),
  Schema.Struct({
    provider: ImportSourceCredentials.cases.harvest.fields.provider,
    secrets: ImportSourceCredentials.cases.harvest.fields.secrets,
  }),
]).pipe(
  Schema.annotate({ identifier: "RpcExternalScopeListCredentials" }),
  Schema.toTaggedUnion("provider")
);

export type ExternalScopeListCredentials =
  typeof ExternalScopeListCredentials.Type;

/** An external scope that credentials reach, such as a Toggl workspace. The import of a source whose credentials reach several reads the chosen one. */
export const ExternalScope = Schema.Struct({
  externalScopeId: ExternalScopeId,
  name: Schema.String,
}).annotate({ identifier: "RpcExternalScope" });

export type ExternalScope = typeof ExternalScope.Type;

export const ImportPreview = Schema.Struct({
  clients: Schema.Array(
    Schema.Struct({
      externalId: ExternalClientId,
      name: Schema.String,
      clientId: Schema.NullOr(ClientId),
    })
  ),
  projects: Schema.Array(
    Schema.Struct({
      externalId: ExternalProjectId,
      name: Schema.String,
      externalClientId: Schema.NullOr(ExternalClientId),
      projectId: Schema.NullOr(ProjectId),
    })
  ),
}).annotate({ identifier: "RpcImportPreview" });

export type ImportPreview = typeof ImportPreview.Type;

export const ClientImport = Schema.TaggedUnion({
  Create: {},
  Link: { clientId: ClientId },
});

export type ClientImport = typeof ClientImport.Type;

/** The external projects an Import copies, and how each of their external clients becomes a Client. */
export const ImportSelection = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Record(ExternalClientId, ClientImport),
});

export type ImportSelection = typeof ImportSelection.Type;

const ImportResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

const IntegrationImportResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  skipped: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export class ImportRpcs extends RpcGroup.make(
  Rpc.make("import/apply-integration", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: IntegrationImportResult,
    error: Schema.Union([
      IntegrationNotFoundError,
      ProviderCredentialsRejectedError,
      HttpApiError.BadRequest,
      AuthorizationError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("import/list-external-scopes", {
    payload: Schema.Struct({
      credentials: ExternalScopeListCredentials,
    }),
    success: Schema.Array(ExternalScope),
    error: Schema.Union([
      ProviderCredentialsRejectedError,
      AuthorizationError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("import/preview", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
    }),
    success: ImportPreview,
    error: Schema.Union([
      ProviderCredentialsRejectedError,
      AuthorizationError,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("import/apply", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
      ...ImportSelection.fields,
    }),
    success: ImportResult,
    error: Schema.Union([
      HttpApiError.BadRequest,
      ProviderCredentialsRejectedError,
      AuthorizationError,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
