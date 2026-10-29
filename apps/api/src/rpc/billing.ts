import {
  BillingOperations,
  BillingSettingsPatch,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { BillingRpcs } from "@recount/protocol/rpc/v1";
import {
  ProjectNotFoundError,
  WorkspaceMemberNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { BillingQueries } from "@recount/runtime-server/billing";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const billingRpcHandlersLayer = BillingRpcs.toLayer({
  "v1/billing/get": withWorkspaceExecution(
    Effect.fn("Rpc.Billing.get")(function* () {
      const billingQueries = yield* BillingQueries;

      return yield* billingQueries.get;
    })
  ),
  "v1/billing/set-hourly-rate": withWorkspaceExecution(
    Effect.fn("Rpc.Billing.setHourlyRate")(
      function* (payload) {
        const billingOperations = yield* BillingOperations;

        const command =
          yield* Schema.decodeEffect(SetHourlyRateCommand)(payload);

        return yield* billingOperations.setHourlyRate(command);
      },
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(new WorkspaceMemberNotFoundError()),
      })
    )
  ),
  "v1/billing/update-settings": withWorkspaceExecution(
    Effect.fn("Rpc.Billing.updateSettings")(
      function* (payload) {
        const billingOperations = yield* BillingOperations;

        const command = yield* UpdateBillingSettingsCommand.makeEffect({
          patch: yield* Schema.decodeEffect(BillingSettingsPatch)(payload),
        });

        return yield* billingOperations.updateSettings(command);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
      })
    )
  ),
});
