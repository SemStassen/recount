import { ImportRpcs } from "@recount/protocol/rpc/v1";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import {
  ApplyImportCommand,
  ImportIntegrationProjectsCommand,
  ImportOperations,
  ImportQueries,
} from "@recount/runtime-server/imports";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const importRpcHandlersLayer = ImportRpcs.toLayer({
  "v1/import/import-integration-projects": Effect.fn(
    "Rpc.Import.importIntegrationProjects"
  )(
    function* (payload) {
      const importOperations = yield* ImportOperations;

      const command =
        yield* ImportIntegrationProjectsCommand.makeEffect(payload);

      return yield* importOperations.importIntegrationProjects(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      "integrations/IntegrationNotFoundError": (error) =>
        Effect.fail(
          new IntegrationNotFoundError({ integrationId: error.integrationId })
        ),
    })
  ),
  "v1/import/list-external-scopes": Effect.fn("Rpc.Import.listExternalScopes")(
    function* (payload) {
      const importQueries = yield* ImportQueries;

      return yield* importQueries.listExternalScopes(payload.credentials);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "connections/ProviderCredentialsRejectedError": () =>
        Effect.fail(new HttpApiError.BadRequest()),
    })
  ),
  "v1/import/preview-import": Effect.fn("Rpc.Import.previewImport")(
    function* (payload) {
      const importQueries = yield* ImportQueries;

      return yield* importQueries.previewImport(payload.credentials);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "connections/ProviderCredentialsRejectedError": () =>
        Effect.fail(new HttpApiError.BadRequest()),
    })
  ),
  "v1/import/apply-import": Effect.fn("Rpc.Import.applyImport")(
    function* (payload) {
      const importOperations = yield* ImportOperations;

      const command = yield* ApplyImportCommand.makeEffect(payload);

      return yield* importOperations.applyImport(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    )
  ),
});
