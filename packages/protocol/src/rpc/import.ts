import {
  ExternalScope,
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
  ProviderUnavailableError,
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
  Rpc.make(ApplyIntegrationImportCommand.tag, {
    payload: ApplyIntegrationImportCommand,
    success: IntegrationImportResult,
    error: ApplyIntegrationImportCommand.error,
  }),
  Rpc.make("import/list-external-scopes", {
    payload: Schema.Struct({
      credentials: UnscopedImportCredentials,
    }),
    success: Schema.Array(ExternalScope),
    error: Schema.Union([
      ProviderCredentialsRejectedError,
      ProviderUnavailableError,
      AuthorizationError,
    ]),
  }),
  Rpc.make("import/preview", {
    payload: Schema.Struct({
      credentials: ImportSourceCredentials,
    }),
    success: ImportPreview,
    error: Schema.Union([
      ProviderCredentialsRejectedError,
      ProviderUnavailableError,
      AuthorizationError,
    ]),
  }),
  Rpc.make(ApplyImportCommand.tag, {
    payload: ApplyImportCommand,
    success: ImportResult,
    error: ApplyImportCommand.error,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
