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
  it.effect("change only the acting user's week start", () =>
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

      expect(yield* get(actingUser)).toStrictEqual({ weekStartsOn: "monday" });

      expect(
        yield* update(UserPreferencesPatch.make({ weekStartsOn: "sunday" }))
      ).toStrictEqual({ weekStartsOn: "sunday" });

      expect(yield* update(UserPreferencesPatch.make({}))).toStrictEqual({
        weekStartsOn: "sunday",
      });

      expect(yield* get(actingUser)).toStrictEqual({ weekStartsOn: "sunday" });
      expect(yield* get(otherUser)).toStrictEqual({ weekStartsOn: "monday" });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
