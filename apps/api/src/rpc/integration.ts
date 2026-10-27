import { IntegrationRpcs } from "@recount/protocol/rpc/v1";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import {
  ApplyImportCommand,
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
  ImportIntegrationProjectsCommand,
  IntegrationOperations,
  IntegrationQueries,
  PreviewImportCommand,
} from "@recount/runtime-server/integrations";
import { Effect, Redacted, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const IntegrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "v1/integration/create": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.create")(
      function* (payload) {
        const integrationOperations = yield* IntegrationOperations;

        const command = yield* CreateIntegrationCommand.makeEffect({
          ...payload,
          credentials: Redacted.make(payload.credentials),
        });

        return yield* integrationOperations.createIntegration(
          command.id,
          command.provider,
          command.credentials
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "integrations/ProviderError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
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
      })
    )
  ),
  "v1/integration/previewImport": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.previewImport")(
      function* (payload) {
        const integrationQueries = yield* IntegrationQueries;

        const command = yield* PreviewImportCommand.makeEffect({
          ...payload,
          credentials: Redacted.make(payload.credentials),
        });

        return yield* integrationQueries.previewImport(
          command.provider,
          command.credentials
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "integrations/ProviderError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
      })
    )
  ),
  "v1/integration/applyImport": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.applyImport")(
      function* (payload) {
        const integrationOperations = yield* IntegrationOperations;

        const command = yield* ApplyImportCommand.makeEffect({
          ...payload,
          credentials: Redacted.make(payload.credentials),
        });

        return yield* integrationOperations.applyImport(
          command.provider,
          command.credentials,
          command.plan
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "integrations/ProviderError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
        "client/ClientNotFoundError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
        "project/ClientNotAssignableError": () =>
          Effect.fail(new HttpApiError.BadRequest()),
      })
    )
  ),
  "v1/integration/list": withWorkspaceExecution(
    Effect.fn("Rpc.Integration.list")(function* () {
      const integrationQueries = yield* IntegrationQueries;

      return yield* integrationQueries.list;
    })
  ),
});
