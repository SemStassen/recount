import {
  UpdateUserPreferencesCommand,
  UserPreferencesOperations,
} from "@recount/domain/identity";
import { UserPreferencesRpcs } from "@recount/protocol/rpc";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { UserPreferencesQueries } from "#capabilities/identity";

import { withUserExecution } from "../execution/request-execution.ts";

export const userPreferencesRpcHandlersLayer = UserPreferencesRpcs.toLayer({
  "user-preferences/get": Effect.fn("Rpc.UserPreferences.get")(function* () {
    const userPreferencesQueries = yield* UserPreferencesQueries;

    return yield* userPreferencesQueries.get;
  }, withUserExecution),
  "user-preferences/update": Effect.fn("Rpc.UserPreferences.update")(
    function* (payload) {
      const userPreferencesOperations = yield* UserPreferencesOperations;

      const command = yield* UpdateUserPreferencesCommand.makeEffect({
        patch: payload,
      });

      return yield* userPreferencesOperations.update(command);
    },
    withUserExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    )
  ),
});
