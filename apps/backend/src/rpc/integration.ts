import { IntegrationRpcs } from "@recount/protocol/rpc/v1";
import { IntegrationNotFoundError } from "@recount/protocol/rpc/v1/errors";
import {
  CreateLinearIntegrationCommand,
  DeleteIntegrationCommand,
  IntegrationOperations,
  IntegrationQueries,
} from "@recount/runtime-server/modules/integrations";
import { Effect, Redacted, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const IntegrationsRpcHandlersLayer = IntegrationRpcs.toLayer(
  Effect.succeed({
    "v1/integration/create": withWorkspaceExecution(
      Effect.fn("Rpc.Integration.create")(
        (payload) =>
          Effect.gen(function* () {
            const operations = yield* IntegrationOperations;

            const command = yield* CreateLinearIntegrationCommand.makeEffect({
              ...payload,
              credentials: Redacted.make(payload.credentials),
            });

            return yield* operations.createLinearIntegration(command);
          }),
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
        (payload) =>
          Effect.gen(function* () {
            const operations = yield* IntegrationOperations;
            const command = yield* DeleteIntegrationCommand.makeEffect(payload);

            return yield* operations.deleteIntegration(command);
          }),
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
    "v1/integration/list": withWorkspaceExecution(
      Effect.fn("Rpc.Integration.list")(
        () =>
          Effect.gen(function* () {
            const queries = yield* IntegrationQueries;

            return yield* queries.list();
          }),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
  })
);
