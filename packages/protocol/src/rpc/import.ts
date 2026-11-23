import {
  ExternalScope,
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
  UnscopedImportCredentials,
} from "@recount/domain/connector";
import { ImportPreview, ImportSelection } from "@recount/domain/import";
import { IntegrationNotFoundError } from "@recount/domain/integration";
import { IntegrationId, AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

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
      AuthorizationError,
    ]),
  }),
  Rpc.make("import/list-external-scopes", {
    payload: Schema.Struct({
      credentials: UnscopedImportCredentials,
    }),
    success: Schema.Array(ExternalScope),
    error: Schema.Union([ProviderCredentialsRejectedError, AuthorizationError]),
  }),
  Rpc.make("import/preview", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
    }),
    success: ImportPreview,
    error: Schema.Union([ProviderCredentialsRejectedError, AuthorizationError]),
  }),
  Rpc.make("import/apply", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
      ...ImportSelection.fields,
    }),
    success: ImportResult,
    error: Schema.Union([ProviderCredentialsRejectedError, AuthorizationError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
