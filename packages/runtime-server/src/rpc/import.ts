import { ImportRpcs } from "@recount/protocol/rpc";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/errors";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
  ImportOperations,
  ImportQueries,
} from "#capabilities/import";

import { withWorkspaceExecution } from "../execution/request-execution.ts";

export const importRpcHandlersLayer = ImportRpcs.toLayer({
  "import/apply-integration": Effect.fn("Rpc.Import.applyIntegration")(
    function* (payload) {
      const importOperations = yield* ImportOperations;

      const command = yield* ApplyIntegrationImportCommand.makeEffect({
        input: payload,
      });

      return yield* importOperations.applyIntegration(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
      "integration/IntegrationNotFoundError": (error) =>
        Effect.fail(
          new IntegrationNotFoundError({ integrationId: error.integrationId })
        ),
    })
  ),
  "import/list-external-scopes": Effect.fn("Rpc.Import.listExternalScopes")(
    function* (payload) {
      const importQueries = yield* ImportQueries;

      return yield* importQueries.listExternalScopes(payload.credentials);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
      "connector/ProviderCredentialsRejectedError": () =>
        Effect.fail(new HttpApiError.BadRequest()),
    })
  ),
  "import/preview": Effect.fn("Rpc.Import.preview")(
    function* (payload) {
      const importQueries = yield* ImportQueries;

      return yield* importQueries.preview(payload.credentials);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
      "connector/ProviderCredentialsRejectedError": () =>
        Effect.fail(new HttpApiError.BadRequest()),
    })
  ),
  "import/apply": Effect.fn("Rpc.Import.apply")(
    function* (payload) {
      const importOperations = yield* ImportOperations;

      const command = yield* ApplyImportCommand.makeEffect({ input: payload });

      return yield* importOperations.apply(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
      "connector/ProviderCredentialsRejectedError": () =>
        Effect.fail(new HttpApiError.BadRequest()),
    })
  ),
});
