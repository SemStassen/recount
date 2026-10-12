import { IntegrationRpcs } from "@recount/protocol/rpc/v1";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import {
  CreateLinearIntegrationCommand,
  DeleteIntegrationCommand,
  ImportIntegrationProjectsCommand,
  IntegrationOperations,
  IntegrationQueries,
} from "@recount/runtime-server/modules/integrations";
import { Effect, Redacted, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const IntegrationsRpcHandlersLayer = IntegrationRpcs.toLayer({
  "v1/integration/create": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.create")(
      function* (payload) {
        const integrationOperations = yield* IntegrationOperations;

        const command = yield* CreateLinearIntegrationCommand.makeEffect({
          ...payload,
          credentials: Redacted.make(payload.credentials),
        });

        return yield* integrationOperations.createLinearIntegration(
          command.id,
          command.credentials
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "integrations/ProviderError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
        EncryptionError: () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/integration/delete": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.delete")(
      function* (payload) {
        const integrationOperations = yield* IntegrationOperations;
        const command = yield* DeleteIntegrationCommand.makeEffect(payload);

        return yield* integrationOperations.deleteIntegration(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "integrations/IntegrationNotFoundError": (error) =>
          Effect.fail(
            new IntegrationNotFoundError({
              integrationId: error.integrationId,
            })
          ),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/integration/importProjects": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.importProjects")(
      function* (payload) {
        const integrationOperations = yield* IntegrationOperations;

        const command =
          yield* ImportIntegrationProjectsCommand.makeEffect(payload);

        return yield* integrationOperations.importProjects(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "integrations/IntegrationNotFoundError": (error) =>
          Effect.fail(
            new IntegrationNotFoundError({ integrationId: error.integrationId })
          ),
        "integrations/IntegrationCredentialsUnreadableError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "integrations/ProviderError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
        "client/ClientNotFoundError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
        "project/ClientNotAssignableError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/integration/list": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.list")(
      function* () {
        const integrationQueries = yield* IntegrationQueries;

        return yield* integrationQueries.list;
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
