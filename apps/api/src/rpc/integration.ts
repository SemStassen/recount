import { IntegrationRpcs } from "@recount/protocol/rpc/v1";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import {
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
  IntegrationOperations,
  IntegrationQueries,
} from "@recount/runtime-server/integrations";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "v1/integration/create": Effect.fn("Rpc.Integration.create")(
    function* (payload) {
      const integrationOperations = yield* IntegrationOperations;

      const command = yield* CreateIntegrationCommand.makeEffect(payload);

      return yield* integrationOperations.createIntegration(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      "connections/ProviderCredentialsRejectedError": () =>
        Effect.fail(new HttpApiError.BadRequest()),
    })
  ),
  "v1/integration/delete": Effect.fn("Rpc.Integration.delete")(
    function* (payload) {
      const integrationOperations = yield* IntegrationOperations;

      const command = yield* DeleteIntegrationCommand.makeEffect(payload);

      return yield* integrationOperations.deleteIntegration(command);
    },
    withWorkspaceExecution,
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
  ),
  "v1/integration/list": Effect.fn("Rpc.Integration.list")(function* () {
    const integrationQueries = yield* IntegrationQueries;

    return yield* integrationQueries.list;
  }, withWorkspaceExecution),
});
