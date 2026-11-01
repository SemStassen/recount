import { describe, expect, it } from "@effect/vitest";
import {
  UserPreferencesOperations,
  UserPreferencesPatch,
} from "@recount/domain/identity";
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
          Effect.flatMap((operations) => operations.update({ patch })),
          asUser(actingUser)
        );

      const get = (user: typeof actingUser) =>
        UserPreferencesQueries.pipe(
          Effect.flatMap((queries) => queries.get),
          asUser(user)
        );

      const defaults = { weekStartsOn: "monday", clockFormat: "24h" };
      const changed = { weekStartsOn: "sunday", clockFormat: "12h" };

      expect(yield* get(actingUser)).toStrictEqual(defaults);

      expect(
        yield* update(UserPreferencesPatch.make({ weekStartsOn: "sunday" }))
      ).toStrictEqual({ ...defaults, weekStartsOn: "sunday" });

      expect(
        yield* update(UserPreferencesPatch.make({ clockFormat: "12h" }))
      ).toStrictEqual(changed);

      expect(yield* update(UserPreferencesPatch.make({}))).toStrictEqual(
        changed
      );

      expect(yield* get(actingUser)).toStrictEqual(changed);
      expect(yield* get(otherUser)).toStrictEqual(defaults);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
