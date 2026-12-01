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
import { workspaceServerOnlyCommandRpc } from "./workspace-server-only-command-rpc.ts";

export class ImportQueryRpcs extends RpcGroup.make(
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
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

export class ImportServerOnlyCommandRpcs extends RpcGroup.make(
  workspaceServerOnlyCommandRpc(ApplyIntegrationImportCommand),
  workspaceServerOnlyCommandRpc(ApplyImportCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
