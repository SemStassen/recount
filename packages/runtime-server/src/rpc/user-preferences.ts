import {
  UpdateUserPreferencesCommand,
  UserPreferencesOperations,
} from "@recount/domain/identity";
import { UserPreferencesRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { UserPreferencesQueries } from "#capabilities/identity";
import { withUserExecution } from "#execution";

export const userPreferencesRpcHandlersLayer = UserPreferencesRpcs.toLayer({
  "user-preferences/get": Effect.fn("Rpc.UserPreferences.get")(function* () {
    const userPreferencesQueries = yield* UserPreferencesQueries;

    return yield* userPreferencesQueries.get;
  }, withUserExecution),
  "user-preferences/update": Effect.fn("Rpc.UserPreferences.update")(function* (
    payload
  ) {
    const userPreferencesOperations = yield* UserPreferencesOperations;

    const command = UpdateUserPreferencesCommand.make({
      patch: payload,
    });

    return yield* userPreferencesOperations.update(command);
  }, withUserExecution),
});
