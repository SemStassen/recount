import { IntegrationRpcs } from "@recount/protocol/rpc/v1";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
  IntegrationOperations,
  IntegrationQueries,
} from "@recount/runtime-server/integration";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const integrationRpcHandlersLayer = IntegrationRpcs.toLayer({
  "v1/integration/connect": Effect.fn("Rpc.Integration.connect")(
    function* (payload) {
      const integrationOperations = yield* IntegrationOperations;

      const command = yield* ConnectIntegrationCommand.makeEffect({
        input: payload,
      });

      return yield* integrationOperations.connect(command);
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
  "v1/integration/disconnect": Effect.fn("Rpc.Integration.disconnect")(
    function* (payload) {
      const integrationOperations = yield* IntegrationOperations;

      const command = yield* DisconnectIntegrationCommand.makeEffect({
        input: payload,
      });

      return yield* integrationOperations.disconnect(command);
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
          new IntegrationNotFoundError({
            integrationId: error.integrationId,
          })
        ),
    })
  ),
  "v1/integration/list": Effect.fn("Rpc.Integration.list")(
    function* () {
      const integrationQueries = yield* IntegrationQueries;

      return yield* integrationQueries.list;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
});
