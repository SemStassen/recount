import { describe, expect, it } from "@effect/vitest";
import {
  UpdateUserPreferencesCommand,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { UserPreferencesOperations } from "@recount/domain/identity/operations";
import { Effect } from "effect";

import { UserPreferencesQueries } from "#capabilities/identity";

import { seedUser } from "../../seed/user.ts";
import { asUser, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("user preferences", () => {
  it.effect("change only the acting user's preferences", () =>
    Effect.gen(function* () {
      const actingUser = yield* seedUser();
      const otherUser = yield* seedUser();

      const update = (patch: UserPreferencesPatch) =>
        UserPreferencesOperations.pipe(
          Effect.flatMap((operations) =>
            operations.update(UpdateUserPreferencesCommand.make({ patch }))
          ),
          asUser(actingUser)
        );

      const get = (user: typeof actingUser) =>
        UserPreferencesQueries.pipe(
          Effect.flatMap((queries) => queries.get),
          asUser(user)
        );

      const defaults = { weekStartsOn: "monday", clockFormat: "24h" };
      const changed = { weekStartsOn: "sunday", clockFormat: "12h" };

      const initial = yield* get(actingUser);
      expect(initial).toStrictEqual(defaults);

      const afterWeekStart = yield* update(
        UserPreferencesPatch.make({ weekStartsOn: "sunday" })
      );

      expect(afterWeekStart).toStrictEqual({
        ...defaults,
        weekStartsOn: "sunday",
      });

      const afterClockFormat = yield* update(
        UserPreferencesPatch.make({ clockFormat: "12h" })
      );

      expect(afterClockFormat).toStrictEqual(changed);

      const afterEmptyPatch = yield* update(UserPreferencesPatch.make({}));
      expect(afterEmptyPatch).toStrictEqual(changed);

      const stored = yield* get(actingUser);
      expect(stored).toStrictEqual(changed);
      const otherUserPreferences = yield* get(otherUser);
      expect(otherUserPreferences).toStrictEqual(defaults);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
