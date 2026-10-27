import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationId,
  ProjectId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { IntegrationNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export const IntegrationProvider = Schema.Literals(["linear", "float"]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const IntegrationSummary = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
}).annotate({ identifier: "RpcV1IntegrationSummary" });

export type IntegrationSummary = typeof IntegrationSummary.Type;

const ApiKeyCredentials = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});

const CreateIntegrationInput = Schema.Struct({
  provider: IntegrationProvider,
  credentials: ApiKeyCredentials,
});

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

export const ClientImportChoice = Schema.Union([
  Schema.TaggedStruct("Create", {}),
  Schema.TaggedStruct("Link", { clientId: ClientId }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type ClientImportChoice = typeof ClientImportChoice.Type;

export const ImportPlan = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Array(
    Schema.Struct({
      externalClientId: ExternalClientId,
      choice: ClientImportChoice,
    })
  ),
}).annotate({ identifier: "RpcV1ImportPlan" });

export type ImportPlan = typeof ImportPlan.Type;

const ApplyImportInput = Schema.Struct({
  provider: IntegrationProvider,
  credentials: ApiKeyCredentials,
  plan: ImportPlan,
});

export const ImportResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export type ImportResult = typeof ImportResult.Type;

export const ImportProjectsResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  skipped: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export type ImportProjectsResult = typeof ImportProjectsResult.Type;

export class IntegrationRpcs extends RpcGroup.make(
  Rpc.make("v1/integration/create", {
    payload: CreateIntegrationInput,
    success: IntegrationSummary,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/delete", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: Schema.Void,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/importProjects", {
    payload: Schema.Struct({ id: IntegrationId }),
    success: ImportProjectsResult,
    error: Schema.Union([
      IntegrationNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/previewImport", {
    payload: Schema.Struct({
      provider: IntegrationProvider,
      credentials: ApiKeyCredentials,
    }),
    success: ImportPreview,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/applyImport", {
    payload: ApplyImportInput,
    success: ImportResult,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/integration/list", {
    payload: Schema.Void,
    success: Schema.Array(IntegrationSummary),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
