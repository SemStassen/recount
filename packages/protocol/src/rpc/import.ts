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

import { actionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class ImportRpcs extends RpcGroup.make(
  actionRpc(ApplyIntegrationImportCommand),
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
  actionRpc(ApplyImportCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
