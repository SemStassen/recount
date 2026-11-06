import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
  IntegrationId,
  ProjectId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { IntegrationNotFoundError } from "./errors.ts";
import type { IntegrationProvider } from "./integration.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

/** What each Import Source needs to read an account, keyed by the source. */
export const ImportSourceCredentials = Schema.Union([
  Schema.Struct({
    provider: Schema.Literal("float" satisfies IntegrationProvider),
    secrets: Schema.Struct({
      apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
  }),
  Schema.Struct({
    provider: Schema.Literal("early" satisfies IntegrationProvider),
    secrets: Schema.Struct({
      apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
      apiSecret: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
  }),
  Schema.Struct({
    provider: Schema.Literal("toggl" satisfies IntegrationProvider),
    secrets: Schema.Struct({
      apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
    externalScopeId: ExternalScopeId,
  }),
  Schema.Struct({
    provider: Schema.Literal("harvest" satisfies IntegrationProvider),
    secrets: Schema.Struct({
      accessToken: Schema.RedactedFromValue(Schema.NonEmptyString),
    }),
    externalScopeId: ExternalScopeId,
  }),
]).pipe(
  Schema.annotate({ identifier: "RpcV1ImportSourceCredentials" }),
  Schema.toTaggedUnion("provider")
);

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

/** What each Import Source whose credentials reach several external scopes needs to list them, before one is chosen. */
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
  Schema.annotate({ identifier: "RpcV1ExternalScopeListCredentials" }),
  Schema.toTaggedUnion("provider")
);

export type ExternalScopeListCredentials =
  typeof ExternalScopeListCredentials.Type;

/** An external scope that credentials reach, such as a Toggl workspace. The import of a source whose credentials reach several reads the chosen one. */
export const ExternalScope = Schema.Struct({
  externalScopeId: ExternalScopeId,
  name: Schema.String,
}).annotate({ identifier: "RpcV1ExternalScope" });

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
}).annotate({ identifier: "RpcV1ImportPreview" });

export type ImportPreview = typeof ImportPreview.Type;

export const ClientImport = Schema.Union([
  Schema.TaggedStruct("Create", {}),
  Schema.TaggedStruct("Link", { clientId: ClientId }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type ClientImport = typeof ClientImport.Type;

/** The external projects an Import copies, and how each of their external clients becomes a Client. */
export const ImportSelection = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Record(ExternalClientId, ClientImport),
});

export type ImportSelection = typeof ImportSelection.Type;

export const ImportResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export type ImportResult = typeof ImportResult.Type;

export const ImportProjectsResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  skipped: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export type ImportProjectsResult = typeof ImportProjectsResult.Type;

export class ImportRpcs extends RpcGroup.make(
  Rpc.make("v1/import/import-all-projects", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: ImportProjectsResult,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/import/list-external-scopes", {
    payload: Schema.Struct({
      credentials: ExternalScopeListCredentials,
    }),
    success: Schema.Array(ExternalScope),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/import/preview-import", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
    }),
    success: ImportPreview,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/import/apply-import", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
      ...ImportSelection.fields,
    }),
    success: ImportResult,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
