import {
  ExternalScope,
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
  UnscopedImportCredentials,
} from "@recount/domain/connector";
import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
  ImportPreview,
} from "@recount/domain/import";
import { AuthorizationError } from "@recount/kernel";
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
    payload: ApplyIntegrationImportCommand.fields.input,
    success: IntegrationImportResult,
    error: Schema.Union(ApplyIntegrationImportCommand.rejections),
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
    payload: ApplyImportCommand.fields.input,
    success: ImportResult,
    error: Schema.Union(ApplyImportCommand.rejections),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
